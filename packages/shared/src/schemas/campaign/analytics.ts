import { z } from "zod";

const countSchema = z.number().int().nonnegative();

export const engagementStatsSchema = z.object({
  recipients: countSchema,
  sent: countSchema,
  failed: countSchema,
  delivered: countSchema,
  uniqueOpens: countSchema,
  uniqueClicks: countSchema,
  bounces: countSchema,
  complaints: countSchema,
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
