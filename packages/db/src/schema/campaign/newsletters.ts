import { index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { workspaces } from "../workspace/workspaces";
import { templates } from "../template/templates";
import { contactLists } from "../contact/contact-lists";
import { timestamps } from "../_helpers";
import { sendProviders } from "./send-providers";
import { campaigns } from "./campaigns";

export const newsletters = pgTable(
  "newsletters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // "restrict" here would block deleting a workspace.
    templateId: uuid("template_id")
      .notNull()
      .references(() => templates.id),
    listId: uuid("list_id").references(() => contactLists.id, {
      onDelete: "set null",
    }),
    sendProviderId: uuid("send_provider_id").references(
      () => sendProviders.id,
      { onDelete: "set null" },
    ),
    subject: text("subject"),
    ...timestamps,
  },
  (t) => [index("newsletters_workspace_id_idx").on(t.workspaceId)],
);

export const newslettersRelations = relations(newsletters, ({ one, many }) => ({
  workspace: one(workspaces, {
    fields: [newsletters.workspaceId],
    references: [workspaces.id],
  }),
  template: one(templates, {
    fields: [newsletters.templateId],
    references: [templates.id],
  }),
  list: one(contactLists, {
    fields: [newsletters.listId],
    references: [contactLists.id],
  }),
  sendProvider: one(sendProviders, {
    fields: [newsletters.sendProviderId],
    references: [sendProviders.id],
  }),
  campaigns: many(campaigns),
}));
