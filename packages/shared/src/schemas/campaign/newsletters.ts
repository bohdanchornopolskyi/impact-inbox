import { z } from "zod";
import { campaignFieldsSchema } from "./fields";
import { hasSomeField, SOME_FIELD_REQUIRED } from "../some-field";

const newsletterFieldsSchema = campaignFieldsSchema.pick({
  name: true,
  templateId: true,
  listId: true,
  sendProviderId: true,
  subject: true,
});

export const createNewsletterSchema = newsletterFieldsSchema
  .partial()
  .required({ name: true, templateId: true });

export const updateNewsletterSchema = newsletterFieldsSchema
  .partial()
  .refine(hasSomeField, SOME_FIELD_REQUIRED);

export const newsletterSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  name: z.string(),
  templateId: z.string().uuid(),
  templateName: z.string(),
  listId: z.string().uuid().nullable(),
  listName: z.string().nullable(),
  sendProviderId: z.string().uuid().nullable(),
  sendProviderName: z.string().nullable(),
  subject: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export type CreateNewsletterInput = z.infer<typeof createNewsletterSchema>;
export type UpdateNewsletterInput = z.infer<typeof updateNewsletterSchema>;
export type NewsletterData = z.infer<typeof newsletterSchema>;
