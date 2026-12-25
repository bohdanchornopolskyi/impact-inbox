import { z } from "zod";

export const createAccountSchema = z.object({
  userId: z.string(),
});
