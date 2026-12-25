import { z } from "zod";
import type { MailchimpCredentials } from "@repo/shared";
import {
  SendProviderError,
  type DeliverInput,
  type DeliverResult,
  type SendProvider,
} from "src/send-providers/send-provider";

const SEND_URL = "https://mandrillapp.com/api/1.4/messages/send";
const TIMEOUT_MS = 30_000;

const sendResultSchema = z
  .array(
    z.object({
      _id: z.string().min(1),
      status: z.string(),
      reject_reason: z.string().nullish(),
    }),
  )
  .nonempty();
const apiErrorSchema = z.object({ message: z.string() });

/** Mailchimp Transactional. It has no idempotency keys, so a retry sends a second email. */
export class MailchimpProvider implements SendProvider {
  constructor(private readonly credentials: MailchimpCredentials) {}

  async deliver(input: DeliverInput): Promise<DeliverResult> {
    let response: Response;
    let body: unknown;
    try {
      response = await fetch(SEND_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        body: JSON.stringify({
          key: this.credentials.apiKey,
          message: {
            from_name: input.from.name,
            from_email: input.from.email,
            to: [{ email: input.to, type: "to" }],
            subject: input.subject,
            html: input.html,
            text: input.text,
            headers: {
              ...input.headers,
              ...(input.replyTo ? { "Reply-To": input.replyTo } : {}),
            },
            track_opens: false,
            track_clicks: false,
            merge: false,
          },
        }),
      });
      body = await response.json();
    } catch {
      throw new SendProviderError(
        "Could not reach Mailchimp. Try again later.",
      );
    }

    if (!response.ok) {
      const { data } = apiErrorSchema.safeParse(body);
      throw this.failure(
        data?.message ?? `error ${response.status}`,
        response.status === 429,
      );
    }

    const { data } = sendResultSchema.safeParse(body);
    if (!data) {
      throw this.failure("unexpected response");
    }

    const [{ _id, status, reject_reason }] = data;
    if (status === "rejected" || status === "invalid") {
      throw this.failure(reject_reason ?? `the address is ${status}`);
    }

    return { providerMessageId: _id };
  }

  private failure(reason: string, rateLimited = false): SendProviderError {
    return new SendProviderError(
      `Mailchimp could not send the email: ${reason}`,
      [this.credentials.apiKey, this.credentials.webhookKey],
      rateLimited,
    );
  }
}
