import { isIP } from "node:net";
import { createTransport } from "nodemailer";
import type { SmtpCredentials } from "@repo/shared";
import {
  SendProviderError,
  type DeliverInput,
  type DeliverResult,
  type SendProvider,
} from "src/send-providers/send-provider";
import {
  allowsPrivateSmtpHosts,
  resolveSmtpAddress,
} from "src/send-providers/smtp-address";

const CONNECTION_TIMEOUT_MS = 15_000;
const SOCKET_TIMEOUT_MS = 30_000;

export class SmtpProvider implements SendProvider {
  constructor(private readonly credentials: SmtpCredentials) {}

  // ponytail: one connection per email, pool them if campaign throughput needs it
  async deliver(input: DeliverInput): Promise<DeliverResult> {
    const { host, port, secure, username, password } = this.credentials;
    const address = await resolveSmtpAddress(host);
    const auth =
      username && password ? { user: username, pass: password } : undefined;
    const transport = createTransport({
      host: address,
      servername: isIP(host) ? undefined : host,
      port,
      secure,
      auth,
      requireTLS: !secure && Boolean(auth) && !allowsPrivateSmtpHosts(),
      connectionTimeout: CONNECTION_TIMEOUT_MS,
      greetingTimeout: CONNECTION_TIMEOUT_MS,
      socketTimeout: SOCKET_TIMEOUT_MS,
      disableFileAccess: true,
      disableUrlAccess: true,
    });

    try {
      const { messageId } = await transport.sendMail({
        from: { name: input.from.name, address: input.from.email },
        to: { name: "", address: input.to },
        replyTo: input.replyTo ?? undefined,
        subject: input.subject,
        html: input.html,
        text: input.text,
        headers: input.headers,
      });
      return { providerMessageId: messageId };
    } catch (error) {
      throw new SendProviderError(describeError(error), [
        username && password && `\u0000${username}\u0000${password}`,
        password,
        username,
      ]);
    } finally {
      transport.close();
    }
  }
}

function describeError(error: unknown): string {
  const { code, response } = error as { code?: string; response?: string };

  switch (code) {
    case "EAUTH":
    case "ENOAUTH":
      return "The SMTP server rejected the username or password.";
    case "ETLS":
    case "EREQUIRETLS":
      return "The SMTP server did not accept a secure connection. Check the port and security setting.";
    case "ECONNECTION":
    case "ETIMEDOUT":
    case "ESOCKET":
    case "EDNS":
      return "Could not connect to the SMTP server. Check the host, port and security setting.";
    default:
      return response
        ? `The SMTP server refused the email: ${response}`
        : "The SMTP server could not send the email.";
  }
}
