import {
  boolean,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
import { type SendProviderType } from "@repo/shared";
import { workspaces } from "../workspace/workspaces";
import { timestamps } from "../_helpers";

export const sendProviders = pgTable(
  "send_providers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: text("type").$type<SendProviderType>().notNull(),
    encryptedCredentials: text("encrypted_credentials").notNull(),
    fromName: text("from_name").notNull(),
    fromEmail: text("from_email").notNull(),
    replyTo: text("reply_to"),
    isDefault: boolean("is_default").notNull().default(false),
    ...timestamps,
  },
  (t) => [
    index("send_providers_workspace_id_idx").on(t.workspaceId),
    uniqueIndex("send_providers_workspace_default_unique")
      .on(t.workspaceId)
      .where(sql`${t.isDefault}`),
  ],
);

export const sendProvidersRelations = relations(sendProviders, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [sendProviders.workspaceId],
    references: [workspaces.id],
  }),
}));
