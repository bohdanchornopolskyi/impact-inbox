import { z } from "zod";

export const headerSafeString = (maxLength: number) =>
  z
    .string()
    .min(1)
    .max(maxLength)
    .regex(/^[^\r\n]*$/, "Must not contain line breaks");

export const displayNameSchema = headerSafeString(255);
export const subjectSchema = headerSafeString(998);
export const senderEmailSchema = z.string().max(255).email();
