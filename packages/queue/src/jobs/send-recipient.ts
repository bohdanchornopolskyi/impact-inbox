import { z } from "zod";

export const SEND_RECIPIENT_JOB = "send-recipient" as const;

export const sendRecipientPayloadSchema = z.object({
  recipientSendId: z.string().uuid(),
});

export type SendRecipientPayload = z.infer<typeof sendRecipientPayloadSchema>;
