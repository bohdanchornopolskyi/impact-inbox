import { z } from "zod";

const countSchema = z.number().int().nonnegative();

export const workspaceOverviewSchema = z.object({
  /** `active`, `unsubscribed` and `suppressed` add up to `total`. Suppressed wins when both apply. */
  contacts: z.object({
    total: countSchema,
    active: countSchema,
    unsubscribed: countSchema,
    suppressed: countSchema,
  }),
  /** Leaves out archived templates. */
  templates: countSchema,
  campaigns: countSchema,
  lists: z.object({
    total: countSchema,
    /** Up to four, largest first. */
    largest: z.array(
      z.object({
        id: z.string().uuid(),
        name: z.string(),
        memberCount: countSchema,
      }),
    ),
  }),
});

export type WorkspaceOverviewData = z.infer<typeof workspaceOverviewSchema>;
