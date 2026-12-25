import { promises as dns } from "node:dns";
import { createServer, type AddressInfo, type Server } from "node:net";
import * as nodemailer from "nodemailer";
import type { DeliverInput } from "./send-provider";
import { isPublicAddress, resolveSmtpAddress } from "./smtp-address";
import { SmtpProvider } from "./smtp-provider";

jest.mock("nodemailer", () => {
  const actual = jest.requireActual<typeof import("nodemailer")>("nodemailer");
  return { ...actual, createTransport: jest.fn(actual.createTransport) };
});

const input: DeliverInput = {
  from: { name: "Acme, Inc", email: "news@acme.test" },
  replyTo: "reply@acme.test",
  to: "ada@example.com",
  subject: "Hello",
  html: "<p>Hi</p>",
  text: "Hi",
  headers: { "List-Unsubscribe": "<https://app.test/u/1>" },
  idempotencyKey: "key-1",
};

type Lookup = { address: string; family: number }[];

function mockLookup(...results: Lookup[]) {
  const lookup = jest.spyOn(dns, "lookup") as unknown as jest.Mock;
  results.forEach((result) => lookup.mockResolvedValueOnce(result));
  return lookup;
}

afterEach(() => {
  delete process.env.SMTP_ALLOW_PRIVATE_HOSTS;
  jest.restoreAllMocks();
});

describe("SMTP address rules", () => {
  it.each([
    "0.0.0.0",
    "10.1.2.3",
    "100.64.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "172.31.0.1",
    "192.168.1.1",
    "224.0.0.1",
    "255.255.255.255",
  ])("refuses %s", (address) => {
    expect(isPublicAddress(address, 4)).toBe(false);
  });

  it.each([
    "::",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:8.8.8.8",
    "64:ff9b::7f00:1",
    "2002:7f00:1::",
    "fc00::1",
    "fd12::1",
    "fe80::1",
    "ff02::1",
  ])("refuses %s", (address) => {
    expect(isPublicAddress(address, 6)).toBe(false);
  });

  it("allows public addresses", () => {
    expect(isPublicAddress("8.8.8.8", 4)).toBe(true);
    expect(isPublicAddress("172.32.0.1", 4)).toBe(true);
    expect(isPublicAddress("2606:4700:4700::1111", 6)).toBe(true);
  });

  it("refuses a host when any of its addresses is private", async () => {
    mockLookup([
      { address: "8.8.8.8", family: 4 },
      { address: "::1", family: 6 },
    ]);

    await expect(resolveSmtpAddress("mixed.test")).rejects.toThrow(
      "private network",
    );
  });

  it.each(["127.0.0.1", "2130706433", "localhost"])(
    "refuses the loopback spelling %s",
    async (host) => {
      await expect(resolveSmtpAddress(host)).rejects.toThrow();
    },
  );
});

describe("SmtpProvider", () => {
  const credentials = {
    host: "smtp.rebind.test",
    port: 587,
    secure: false,
    username: "mailer",
    password: "hunter2",
  };

  it("connects to the address it checked and checks again on the next send", async () => {
    const lookup = mockLookup(
      [{ address: "8.8.8.8", family: 4 }],
      [{ address: "127.0.0.1", family: 4 }],
    );
    const createTransport = jest.mocked(nodemailer.createTransport);
    createTransport.mockClear();
    createTransport.mockReturnValueOnce({
      sendMail: jest.fn().mockResolvedValue({ messageId: "<1@acme.test>" }),
      close: jest.fn(),
    } as never);
    const provider = new SmtpProvider(credentials);

    await provider.deliver(input);

    expect(lookup).toHaveBeenCalledTimes(1);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "8.8.8.8",
        servername: "smtp.rebind.test",
        requireTLS: true,
        connectionTimeout: expect.any(Number) as number,
        socketTimeout: expect.any(Number) as number,
      }),
    );

    await expect(provider.deliver(input)).rejects.toThrow("private network");
    expect(createTransport).toHaveBeenCalledTimes(1);
  });

  describe("with a local server", () => {
    let server: Server;
    let received: string;
    let recipientReply: string;
    let authReply: string;

    beforeEach(async () => {
      process.env.SMTP_ALLOW_PRIVATE_HOSTS = "true";
      received = "";
      recipientReply = "250 OK";
      authReply = "235 OK";
      server = createServer((socket) => {
        let inData = false;
        socket.write("220 test\r\n");
        socket.on("error", () => undefined);
        socket.on("data", (chunk) => {
          received += chunk.toString();
          if (inData) {
            if (received.endsWith("\r\n.\r\n")) {
              inData = false;
              socket.write("250 queued\r\n");
            }
            return;
          }
          const line = chunk.toString();
          if (line.startsWith("EHLO")) {
            socket.write("250-test\r\n250 AUTH PLAIN\r\n");
          } else if (line.startsWith("AUTH")) {
            socket.write(`${authReply}\r\n`);
          } else if (line.startsWith("RCPT")) {
            socket.write(`${recipientReply}\r\n`);
          } else if (line.startsWith("DATA")) {
            inData = true;
            socket.write("354 go\r\n");
          } else if (line.startsWith("QUIT")) {
            socket.end("221 bye\r\n");
          } else {
            socket.write("250 OK\r\n");
          }
        });
      });
      await new Promise<void>((resolve) =>
        server.listen(0, "127.0.0.1", resolve),
      );
    });

    afterEach(() => new Promise((resolve) => server.close(resolve)));

    function localProvider() {
      const { port } = server.address() as AddressInfo;
      return new SmtpProvider({ ...credentials, host: "127.0.0.1", port });
    }

    it("delivers with the sender, reply-to and custom headers", async () => {
      const result = await localProvider().deliver(input);

      expect(result.providerMessageId).toMatch(/^<.+@acme\.test>$/);
      expect(received).toContain("RCPT TO:<ada@example.com>");
      expect(received).toContain('From: "Acme, Inc" <news@acme.test>');
      expect(received).toContain("Reply-To: reply@acme.test");
      expect(received).toContain("List-Unsubscribe: <https://app.test/u/1>");
    });

    it("explains rejected credentials without repeating them", async () => {
      authReply = "535 bad login mailer hunter2";

      await expect(localProvider().deliver(input)).rejects.toThrow(
        /^The SMTP server rejected the username or password\.$/,
      );
    });

    it("hides credentials the server repeats in a refusal", async () => {
      const token = Buffer.from("\u0000mailer\u0000hunter2").toString("base64");
      recipientReply = `550 No relay for hunter2 ${token}`;

      const error = await localProvider()
        .deliver(input)
        .catch((reason: Error) => reason);

      expect(error).toMatchObject({
        name: "SendProviderError",
        message: expect.stringContaining("No relay") as string,
      });
      expect((error as Error).message).not.toContain("hunter2");
      expect((error as Error).message).not.toContain(token);
    });
  });
});
