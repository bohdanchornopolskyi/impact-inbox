import { z } from "zod";
import { physicalAddressSchema } from "../physical-address";

export const headerSafeString = (maxLength: number) =>
  z
    .string()
    .min(1)
    .max(maxLength)
    .regex(/^[^\r\n]*$/, "Must not contain line breaks");

export const displayNameSchema = headerSafeString(255);
export const subjectSchema = headerSafeString(998);
export const senderEmailSchema = z.string().max(255).email();

export const campaignFieldsSchema = z.object({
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
