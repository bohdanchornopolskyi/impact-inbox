import { BadRequestException } from "@nestjs/common";
import { createHmac } from "node:crypto";
import { Resend } from "resend";
import { z } from "zod";
import {
  type BounceType,
  type EmailEventType,
  type MailchimpCredentials,
  type ResendCredentials,
} from "@repo/shared";
import { safeEqual } from "src/common/safe-equal";

export type ProviderEvent = {
  messageId: string;
  type: EmailEventType;
  bounceType?: BounceType;
  /** The link a click event reports, as it appeared in the email. */
  link?: string;
  occurredAt: Date;
};

type EventKind = Pick<ProviderEvent, "type" | "bounceType">;

const RESEND_EVENTS = new Map<string, EventKind>([
  ["email.delivered", { type: "delivered" }],
  ["email.opened", { type: "opened" }],
  ["email.clicked", { type: "clicked" }],
  ["email.bounced", { type: "bounced", bounceType: "soft" }],
  // Resend refused to send because the address bounced or complained before.
  ["email.suppressed", { type: "bounced", bounceType: "hard" }],
  ["email.complained", { type: "complained" }],
]);

const MAILCHIMP_EVENTS = new Map<string, EventKind>([
  ["delivered", { type: "delivered" }],
  ["open", { type: "opened" }],
  ["click", { type: "clicked" }],
  ["hard_bounce", { type: "bounced", bounceType: "hard" }],
  ["soft_bounce", { type: "bounced", bounceType: "soft" }],
  ["spam", { type: "complained" }],
]);

const messageIdSchema = z.string().regex(/^[\w-]{1,100}$/);

const resendEventSchema = z.object({
  type: z.string(),
  created_at: z.coerce.date(),
  data: z.object({
    email_id: messageIdSchema,
    bounce: z.object({ type: z.string() }).optional(),
    click: z.object({ link: z.string() }).optional(),
  }),
});

const mailchimpEventSchema = z.object({
  _id: messageIdSchema,
  event: z.string(),
  ts: z.number().int().min(0).max(4_102_444_800),
  url: z.string().nullish(),
});

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new BadRequestException("Invalid webhook body");
  }
}

/** Returns nothing for event types we don't track. */
export function parseResendEvents(body: string): ProviderEvent[] {
  const { data: event } = resendEventSchema.safeParse(parseJson(body));
  const kind = event && RESEND_EVENTS.get(event.type);
  if (!kind) {
    return [];
  }
  return [
    {
      ...kind,
      ...(event.data.bounce?.type === "Permanent"
        ? { bounceType: "hard" }
        : {}),
      messageId: event.data.email_id,
      link: event.data.click?.link,
      occurredAt: event.created_at,
    },
  ];
}

export function parseMailchimpEvents(form: URLSearchParams): ProviderEvent[] {
  const batch = z
    .array(z.unknown())
    .max(1000)
    .safeParse(parseJson(form.get("mandrill_events") ?? ""));
  if (!batch.success) {
    throw new BadRequestException("Invalid webhook body");
  }
  return batch.data.flatMap((item) => {
    const { data: event } = mailchimpEventSchema.safeParse(item);
    const kind = event && MAILCHIMP_EVENTS.get(event.event);
    return kind
      ? [
          {
            ...kind,
            messageId: event._id,
            link: event.url ?? undefined,
            occurredAt: new Date(event.ts * 1000),
          },
        ]
      : [];
  });
}

export type ResendSignature = {
  id: string;
  timestamp: string;
  signature: string;
};

/** The SDK compares in constant time and refuses timestamps over five minutes off. */
export function isResendSignature(
  { apiKey, webhookSecret }: ResendCredentials,
  payload: string,
  headers: ResendSignature,
): boolean {
  if (!webhookSecret) {
    return false;
  }
  try {
    new Resend(apiKey).webhooks.verify({ payload, headers, webhookSecret });
    return true;
  } catch {
    return false;
  }
}

/** The scheme has no timestamp. A replay is harmless because each event is saved once. */
export function isMailchimpSignature(
  { webhookKey }: MailchimpCredentials,
  webhookUrl: string,
  form: URLSearchParams,
  signature: string,
): boolean {
  if (!webhookKey) {
    return false;
  }
  const signed = [...form]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .reduce((text, [name, value]) => text + name + value, webhookUrl);
  const expected = createHmac("sha1", webhookKey)
    .update(signed)
    .digest("base64");
  return safeEqual(signature, expected);
}
