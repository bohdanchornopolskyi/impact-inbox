import { z } from "zod";

export const SEND_CAMPAIGN_JOB = "send-campaign" as const;

export const sendCampaignPayloadSchema = z.object({
  campaignId: z.string().uuid(),
});

export type SendCampaignPayload = z.infer<typeof sendCampaignPayloadSchema>;
