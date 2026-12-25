import { z } from "zod";
import {
  CAMPAIGN_STATUSES,
  type RECIPIENT_SEND_STATUSES,
} from "../../constants/campaign";
import { physicalAddressSchema } from "../physical-address";
import { displayNameSchema, senderEmailSchema, subjectSchema } from "./fields";

const campaignFieldsSchema = z.object({
  name: displayNameSchema,
  templateId: z.string().uuid(),
  listId: z.string().uuid().nullable(),
  sendProviderId: z.string().uuid().nullable(),
  subject: subjectSchema.nullable(),
  fromName: displayNameSchema.nullable(),
  fromEmail: senderEmailSchema.nullable(),
  replyTo: senderEmailSchema.nullable(),
  physicalAddress: physicalAddressSchema,
});

export const createCampaignSchema = campaignFieldsSchema
  .partial()
  .required({ name: true, templateId: true });

export const updateCampaignSchema = campaignFieldsSchema
  .partial()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: "At least one field is required",
  });

export const scheduleCampaignSchema = z.object({
  scheduledAt: z
    .string()
    .datetime({ offset: true })
    .pipe(
      z.coerce.date().refine((date) => date.getTime() > Date.now(), {
        message: "Must be in the future",
      }),
    ),
});

export const listCampaignsQuerySchema = z.object({
  search: z.string().optional(),
  status: z.enum(CAMPAIGN_STATUSES).optional(),
  newsletterId: z.string().uuid().optional(),
  templateId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const countSchema = z.number().int().nonnegative();

export const recipientCountsSchema = z.object({
  queued: countSchema,
  sending: countSchema,
  sent: countSchema,
  failed: countSchema,
} satisfies Record<(typeof RECIPIENT_SEND_STATUSES)[number], typeof countSchema>);

export const campaignSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  name: z.string(),
  status: z.enum(CAMPAIGN_STATUSES),
  templateId: z.string().uuid(),
  templateName: z.string(),
  listId: z.string().uuid().nullable(),
  listName: z.string().nullable(),
  newsletterId: z.string().uuid().nullable(),
  scheduledAt: z.coerce.date().nullable(),
  startedAt: z.coerce.date().nullable(),
  sentAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const campaignDetailSchema = campaignSchema.extend({
  templateRevisionId: z.string().uuid().nullable(),
  sendProviderId: z.string().uuid().nullable(),
  sendProviderName: z.string().nullable(),
  subject: z.string().nullable(),
  fromName: z.string().nullable(),
  fromEmail: z.string().nullable(),
  replyTo: z.string().nullable(),
  physicalAddress: physicalAddressSchema,
  failureReason: z.string().nullable(),
  recipientCounts: recipientCountsSchema,
});

export const campaignAudienceSchema = z.object({ eligibleCount: countSchema });

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;
export type UpdateCampaignInput = z.infer<typeof updateCampaignSchema>;
export type ScheduleCampaignInput = z.infer<typeof scheduleCampaignSchema>;
export type ListCampaignsQuery = z.infer<typeof listCampaignsQuerySchema>;
export type RecipientCountsData = z.infer<typeof recipientCountsSchema>;
export type CampaignData = z.infer<typeof campaignSchema>;
export type CampaignDetailData = z.infer<typeof campaignDetailSchema>;
export type CampaignAudienceData = z.infer<typeof campaignAudienceSchema>;
