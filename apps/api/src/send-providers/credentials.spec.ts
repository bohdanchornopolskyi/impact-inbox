import {
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  decryptCredentials,
  encryptCredentials,
  maskSecret,
  mergeCredentials,
  readCredentials,
  type ProviderCredentials,
} from "./credentials";
import { toSendProviderData } from "./send-provider.mapper";

const originalSecret = process.env.APP_SECRET;
const credentials = {
  apiKey: "re_secret_key_1234",
  webhookSecret: "hook-secret",
};
const smtp: ProviderCredentials = {
  type: "smtp",
  credentials: {
    host: "smtp.acme.test",
    port: 587,
    secure: false,
    username: "mailer-account",
    password: "hunter2-hunter2",
  },
};

beforeEach(() => {
  process.env.APP_SECRET = "unit-test-secret-unit-test-secret";
});

afterAll(() => {
  if (originalSecret === undefined) {
    delete process.env.APP_SECRET;
  } else {
    process.env.APP_SECRET = originalSecret;
  }
});

function storedRow(
  type: "resend" | "smtp",
  value: ProviderCredentials["credentials"],
) {
  return {
    id: "provider-1",
    workspaceId: "workspace-1",
    name: "Main",
    type,
    encryptedCredentials: encryptCredentials("provider-1", value),
    fromName: "Acme",
    fromEmail: "news@acme.test",
    replyTo: null,
    isDefault: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

describe("credential encryption", () => {
  it("round trips without storing the secret or repeating the ciphertext", () => {
    const row = storedRow("resend", credentials);

    expect(decryptCredentials(row)).toEqual({ type: "resend", credentials });
    expect(row.encryptedCredentials).not.toContain(credentials.apiKey);
    expect(encryptCredentials("provider-1", credentials)).not.toBe(
      row.encryptedCredentials,
    );
  });

  it("fails when any part changes, or the row is copied to another provider", () => {
    const row = storedRow("resend", credentials);
    const parts = row.encryptedCredentials.split(".");

    for (const index of [0, 1, 2, 3]) {
      const changed = [...parts];
      const part = changed[index]!;
      changed[index] = (part[0] === "A" ? "B" : "A") + part.slice(1);
      const tampered = { ...row, encryptedCredentials: changed.join(".") };
      expect(() => decryptCredentials(tampered)).toThrow();
      expect(readCredentials(tampered)).toBeNull();
    }

    const shortTag = [...parts];
    shortTag[2] = Buffer.from(shortTag[2]!, "base64url")
      .subarray(0, 4)
      .toString("base64url");
    expect(() =>
      decryptCredentials({ ...row, encryptedCredentials: shortTag.join(".") }),
    ).toThrow();
    expect(() => decryptCredentials({ ...row, id: "provider-2" })).toThrow();
  });

  it.each([undefined, "", "too short"])(
    "returns 503 when APP_SECRET is %p",
    (secret) => {
      const row = storedRow("resend", credentials);
      delete process.env.APP_SECRET;
      if (secret !== undefined) {
        process.env.APP_SECRET = secret;
      }

      expect(() => readCredentials(row)).toThrow(ServiceUnavailableException);
    },
  );
});

describe("masked reads", () => {
  it("never returns secrets", () => {
    const resend = toSendProviderData(storedRow("resend", credentials));
    expect(resend).toMatchObject({
      credentialHint: "…1234",
      webhookConfigured: true,
      smtp: null,
    });
    expect(JSON.stringify(resend)).not.toMatch(/re_secret|hook-secret|v1\./);

    const read = toSendProviderData(storedRow("smtp", smtp.credentials));
    expect(read.smtp).toEqual({
      host: "smtp.acme.test",
      port: 587,
      secure: false,
    });
    expect(JSON.stringify(read)).not.toMatch(/hunter2|mailer-account/);
  });

  it("shows nothing of a short secret", () => {
    expect(maskSecret("short")).toBe("…");
  });

  it("still lists a provider whose credentials can't be read", () => {
    const row = { ...storedRow("resend", credentials), id: "other" };
    expect(toSendProviderData(row).credentialHint).toBeNull();
  });
});

describe("credential updates", () => {
  const resend: ProviderCredentials = { type: "resend", credentials };

  it("keeps omitted secrets and clears null ones", () => {
    expect(
      mergeCredentials(resend, {
        type: "resend",
        credentials: { apiKey: "new" },
      }),
    ).toEqual({
      type: "resend",
      credentials: { ...credentials, apiKey: "new" },
    });
    expect(
      mergeCredentials(resend, {
        type: "resend",
        credentials: { webhookSecret: null },
      }),
    ).toEqual({ type: "resend", credentials: { apiKey: credentials.apiKey } });
  });

  it.each([{ host: "evil.test" }, { port: 2525 }, { secure: true }])(
    "requires the password again for %p",
    (change) => {
      expect(() =>
        mergeCredentials(smtp, { type: "smtp", credentials: change }),
      ).toThrow(BadRequestException);
      expect(
        mergeCredentials(smtp, {
          type: "smtp",
          credentials: { ...change, password: "typed-again" },
        }).credentials,
      ).toMatchObject({ ...change, password: "typed-again" });
      expect(
        mergeCredentials(smtp, {
          type: "smtp",
          credentials: { ...change, username: null, password: null },
        }).credentials,
      ).not.toHaveProperty("password");
    },
  );

  it("keeps the password when the server is sent unchanged", () => {
    expect(
      mergeCredentials(smtp, {
        type: "smtp",
        credentials: { host: "smtp.acme.test", port: 587, secure: false },
      }),
    ).toEqual(smtp);
  });

  it("validates the merged result", () => {
    expect(() =>
      mergeCredentials(smtp, { type: "smtp", credentials: { username: null } }),
    ).toThrow(BadRequestException);
    expect(() =>
      mergeCredentials(null, { type: "smtp", credentials: { port: 25 } }),
    ).toThrow(BadRequestException);
  });
});
