import { z } from "zod";
import { physicalAddressFieldsSchema } from "../physical-address";
import { senderEmailSchema } from "./fields";

const singleLineSchema = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength, `Use ${maxLength} characters or fewer`)
    .regex(/^[^\r\n]*$/, "Use a single line");

const optionalEmailSchema = z
  .string()
  .trim()
  .refine((value) => !value || senderEmailSchema.safeParse(value).success, {
    message: "Enter a valid email address",
  });

/** Empty strings mean "not set" and are saved as null. */
export const campaignFormSchema = z
  .object({
    name: singleLineSchema(255).pipe(z.string().min(1, "Enter a campaign name")),
    templateId: z.string().min(1, "Choose a template"),
    listId: z.string(),
    sendProviderId: z.string(),
    subject: singleLineSchema(998),
    fromName: singleLineSchema(255),
    fromEmail: optionalEmailSchema,
    replyTo: optionalEmailSchema,
  })
  .merge(physicalAddressFieldsSchema);

export type CampaignFormValues = z.infer<typeof campaignFormSchema>;

export const newsletterFormSchema = campaignFormSchema
  .pick({
    templateId: true,
    listId: true,
    sendProviderId: true,
    subject: true,
  })
  .extend({
    name: singleLineSchema(255).pipe(
      z.string().min(1, "Enter a newsletter name"),
    ),
  });

export type NewsletterFormValues = z.infer<typeof newsletterFormSchema>;
