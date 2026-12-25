import { Resend } from "resend";
import type { ResendCredentials } from "@repo/shared";
import {
  SendProviderError,
  type DeliverInput,
  type DeliverResult,
  type SendProvider,
} from "src/send-providers/send-provider";

export class ResendProvider implements SendProvider {
  constructor(
    private readonly credentials: ResendCredentials,
    private readonly resend: Pick<Resend, "emails"> = new Resend(
      credentials.apiKey,
    ),
  ) {}

  async deliver(input: DeliverInput): Promise<DeliverResult> {
    const { name, email } = input.from;
    // Resend reports API and network failures in `error` instead of throwing.
    const { data, error } = await this.resend.emails.send(
      {
        from: `"${name.replace(/["\\]/g, "\\$&")}" <${email}>`,
        to: input.to,
        replyTo: input.replyTo ?? undefined,
        subject: input.subject,
        html: input.html,
        text: input.text,
        headers: input.headers,
      },
      { idempotencyKey: input.idempotencyKey },
    );

    if (error || !data) {
      throw new SendProviderError(
        `Resend could not send the email: ${error?.message ?? "no message id returned"}`,
        [this.credentials.apiKey, this.credentials.webhookSecret],
        // Quota errors are 429 too, but they don't clear up in minutes.
        error?.name === "rate_limit_exceeded",
      );
    }

    return { providerMessageId: data.id };
  }
}
