import { z } from "zod";
import { hasSomeField, SOME_FIELD_REQUIRED } from "./some-field";

export const createUserSchema = z.object({
  name: z.string().min(1).max(255),
  email: z.string().email(),
  role: z.string().optional(),
});

export const getUserByEmailSchema = z.object({
  email: z.string().email(),
});

export const updateProfileSchema = z
  .object({
    name: z.string().min(1).max(255).optional(),
    email: z.string().email().optional(),
  })
  .refine(hasSomeField, SOME_FIELD_REQUIRED);

export const deleteAccountSchema = z.object({
  password: z.string(),
});

export const userProfileSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string(),
  emailVerifiedAt: z.coerce.date().nullable(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
export type UserProfileData = z.infer<typeof userProfileSchema>;
