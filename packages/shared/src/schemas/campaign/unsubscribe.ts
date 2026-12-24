import { z } from "zod";

export const unsubscribePreviewSchema = z.object({
  emailMasked: z.string(),
  listName: z.string().nullable(),
  workspaceName: z.string(),
  listUnsubscribed: z.boolean(),
  globalUnsubscribed: z.boolean(),
});

export const unsubscribeSchema = z
  .object({
    token: z.string().min(1),
    list: z.boolean().optional(),
    global: z.boolean().optional(),
  })
  .refine((value) => Boolean(value.list || value.global), {
    message: "Choose the list, all email, or both",
  });

export type UnsubscribePreviewData = z.infer<typeof unsubscribePreviewSchema>;
export type UnsubscribeInput = z.infer<typeof unsubscribeSchema>;
