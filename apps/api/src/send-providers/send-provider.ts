export type DeliverInput = {
  from: { name: string; email: string };
  replyTo: string | null;
  to: string;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
  idempotencyKey: string;
};

export type DeliverResult = {
  providerMessageId: string;
};

export interface SendProvider {
  deliver(input: DeliverInput): Promise<DeliverResult>;
}

const MAX_ERROR_LENGTH = 500;

/** A failed delivery. The message is safe to store and to show to users. */
export class SendProviderError extends Error {
  constructor(
    message: string,
    secrets: (string | undefined)[] = [],
    /** The provider refused the email for now and certainly didn't send it. */
    readonly rateLimited = false,
  ) {
    const redacted = secrets
      .filter((secret) => secret !== undefined && secret !== "")
      .flatMap((secret) => [secret!, Buffer.from(secret!).toString("base64")])
      .reduce((text, secret) => text.replaceAll(secret, "[hidden]"), message);
    super(redacted.slice(0, MAX_ERROR_LENGTH));
    this.name = "SendProviderError";
  }
}
