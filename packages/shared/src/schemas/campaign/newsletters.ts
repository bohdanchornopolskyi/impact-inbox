import { z } from "zod";
import { displayNameSchema, subjectSchema } from "./fields";

const newsletterFieldsSchema = z.object({
  name: displayNameSchema,
  templateId: z.string().uuid(),
  listId: z.string().uuid().nullable(),
  sendProviderId: z.string().uuid().nullable(),
  subject: subjectSchema.nullable(),
});

export const createNewsletterSchema = newsletterFieldsSchema
  .partial()
  .required({ name: true, templateId: true });

export const updateNewsletterSchema = newsletterFieldsSchema
  .partial()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: "At least one field is required",
  });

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
