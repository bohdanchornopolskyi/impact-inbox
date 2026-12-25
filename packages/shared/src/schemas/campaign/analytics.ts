import { z } from "zod";

const countSchema = z.number().int().nonnegative();

export const engagementStatsSchema = z.object({
  recipients: countSchema,
  sent: countSchema,
  failed: countSchema,
  /** Sent emails of campaigns whose provider reports delivery. The base for the nullable counts. */
  reportedSends: countSchema,
  /** `null` when no provider report says, which is not the same as 0. */
  delivered: countSchema.nullable(),
  uniqueOpens: countSchema,
  uniqueClicks: countSchema,
  bounces: countSchema.nullable(),
  complaints: countSchema.nullable(),
  unsubscribes: countSchema,
});

export const campaignAnalyticsSchema = engagementStatsSchema.extend({
  campaignId: z.string().uuid(),
});

export const templateAnalyticsSchema = engagementStatsSchema.extend({
  templateId: z.string().uuid(),
});

export type EngagementStatsData = z.infer<typeof engagementStatsSchema>;
export type CampaignAnalyticsData = z.infer<typeof campaignAnalyticsSchema>;
export type TemplateAnalyticsData = z.infer<typeof templateAnalyticsSchema>;
