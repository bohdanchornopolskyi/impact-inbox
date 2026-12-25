import { describe, expect, it } from "vitest";
import {
  createCampaignSchema,
  createNewsletterSchema,
  createSendProviderSchema,
  scheduleCampaignSchema,
  sendProviderSchema,
  templateTestSendSchema,
  testSendSchema,
  unsubscribeSchema,
  updateCampaignSchema,
  updateSendProviderSchema,
} from "./index";

const id = "3f0e8f3c-6d0b-4a53-9d0e-0f4f7c1f7a11";
const sender = {
  name: "Main",
  fromName: "Acme",
  fromEmail: "news@acme.test",
  replyTo: "reply@acme.test",
};
const smtp = { host: "smtp.acme.test", port: 587, secure: false };
const lineBreaks = ["\r\nBcc: x@evil.test", "\n", "\r"];

describe("send provider credentials", () => {
  it.each([
    ["resend", { apiKey: "key" }],
    ["resend", { apiKey: "key", webhookSecret: "secret" }],
    ["mailchimp", { apiKey: "key", webhookKey: "secret" }],
    ["smtp", smtp],
    ["smtp", { ...smtp, username: "user", password: "pass" }],
  ])("accepts %s credentials", (type, credentials) => {
    const input = { ...sender, type, credentials };
    expect(createSendProviderSchema.parse(input)).toEqual(input);
  });

  it.each([
    ["resend", smtp],
    ["smtp", { apiKey: "key" }],
    ["smtp", { ...smtp, username: "user" }],
    ["smtp", { ...smtp, port: 70000 }],
    ["postmark", { apiKey: "key" }],
  ])("rejects mismatched %s credentials", (type, credentials) => {
    expect(
      createSendProviderSchema.safeParse({ ...sender, type, credentials })
        .success,
    ).toBe(false);
  });

  it("keeps omitted secrets distinct from cleared ones on update", () => {
    const omitted = { type: "smtp", credentials: { port: 465 } };
    expect(updateSendProviderSchema.parse(omitted)).toEqual(omitted);
    const cleared = {
      type: "smtp",
      credentials: { username: null, password: null },
    };
    expect(updateSendProviderSchema.parse(cleared)).toEqual(cleared);
    expect(
      updateSendProviderSchema.safeParse({
        type: "resend",
        credentials: { apiKey: null },
      }).success,
    ).toBe(false);
    expect(updateSendProviderSchema.safeParse({ type: "resend" }).success).toBe(
      false,
    );
  });

  it("drops secrets from the read model", () => {
    const secret = "do-not-leak";
    const read = sendProviderSchema.parse({
      ...sender,
      id,
      workspaceId: id,
      type: "smtp",
      isDefault: true,
      credentialHint: "us…er",
      webhookConfigured: false,
      smtp: { ...smtp, username: secret, password: secret },
      credentials: { apiKey: secret },
      encryptedCredentials: secret,
      apiKey: secret,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    expect(JSON.stringify(read)).not.toContain(secret);
  });
});

describe("header injection", () => {
  it.each(["name", "fromName", "fromEmail", "replyTo"] as const)(
    "rejects line breaks in provider %s",
    (field) => {
      for (const suffix of lineBreaks) {
        const fields = { ...sender, [field]: sender[field] + suffix };
        expect(
          createSendProviderSchema.safeParse({
            ...fields,
            type: "resend",
            credentials: { apiKey: "key" },
          }).success,
        ).toBe(false);
        expect(
          updateSendProviderSchema.safeParse({ ...fields, type: "resend" })
            .success,
        ).toBe(false);
      }
    },
  );

  it.each(["name", "subject", "fromName", "fromEmail", "replyTo"] as const)(
    "rejects line breaks in campaign %s",
    (field) => {
      const valid = { ...sender, subject: "Hello", templateId: id };
      expect(createCampaignSchema.safeParse(valid).success).toBe(true);
      for (const suffix of lineBreaks) {
        const input = { ...valid, [field]: valid[field] + suffix };
        expect(createCampaignSchema.safeParse(input).success).toBe(false);
        expect(updateCampaignSchema.safeParse(input).success).toBe(false);
      }
    },
  );

  it.each(["name", "subject"])(
    "rejects line breaks in newsletter %s",
    (field) => {
      expect(
        createNewsletterSchema.safeParse({
          name: "Weekly",
          templateId: id,
          [field]: "Hi\nBcc: x@evil.test",
        }).success,
      ).toBe(false);
    },
  );
});

describe("campaign actions", () => {
  it("schedules only future times with an explicit offset", () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    expect(scheduleCampaignSchema.parse({ scheduledAt: future })).toEqual({
      scheduledAt: new Date(future),
    });
    for (const scheduledAt of [
      "2020-01-01T00:00:00Z",
      future.replace("Z", ""),
      null,
    ]) {
      expect(scheduleCampaignSchema.safeParse({ scheduledAt }).success).toBe(
        false,
      );
    }
  });

  it("refuses a recipient address on test send", () => {
    expect(testSendSchema.safeParse({ contactId: id }).success).toBe(true);
    expect(testSendSchema.safeParse({ to: "x@evil.test" }).success).toBe(false);
    expect(
      templateTestSendSchema.safeParse({ sendProviderId: id, to: "x@evil.test" })
        .success,
    ).toBe(false);
  });

  it("requires at least one opt-out", () => {
    expect(unsubscribeSchema.safeParse({ token: "t", list: true }).success).toBe(
      true,
    );
    expect(
      unsubscribeSchema.safeParse({ token: "t", list: false }).success,
    ).toBe(false);
  });
});
