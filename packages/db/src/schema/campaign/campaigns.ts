import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
import { type CampaignStatus, type PhysicalAddressData } from "@repo/shared";
import { workspaces } from "../workspace/workspaces";
import { templates } from "../template/templates";
import { templateRevisions } from "../template/template-revisions";
import { contactLists } from "../contact/contact-lists";
import { recipientSends } from "../analytics/recipient-sends";
import { timestamps } from "../_helpers";
import { sendProviders } from "./send-providers";
import { newsletters } from "./newsletters";

export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // "restrict" on the template keys would block deleting a workspace.
    templateId: uuid("template_id")
      .notNull()
      .references(() => templates.id),
    templateRevisionId: uuid("template_revision_id").references(
      () => templateRevisions.id,
    ),
    listId: uuid("list_id").references(() => contactLists.id, {
      onDelete: "set null",
    }),
    sendProviderId: uuid("send_provider_id").references(
      () => sendProviders.id,
      { onDelete: "set null" },
    ),
    newsletterId: uuid("newsletter_id").references(() => newsletters.id, {
      onDelete: "set null",
    }),
    subject: text("subject"),
    fromName: text("from_name"),
    fromEmail: text("from_email"),
    replyTo: text("reply_to"),
    physicalAddress: jsonb("physical_address").$type<PhysicalAddressData>(),
    status: text("status").$type<CampaignStatus>().notNull().default("draft"),
    scheduledAt: timestamp("scheduled_at"),
    startedAt: timestamp("started_at"),
    sentAt: timestamp("sent_at"),
    failureReason: text("failure_reason"),
    ...timestamps,
  },
  (t) => [
    index("campaigns_workspace_created_at_idx").on(t.workspaceId, t.createdAt),
    index("campaigns_template_id_idx").on(t.templateId),
    index("campaigns_newsletter_id_idx").on(t.newsletterId),
    index("campaigns_scheduled_at_idx")
      .on(t.scheduledAt)
      .where(sql`${t.status} = 'scheduled'`),
  ],
);

export const campaignsRelations = relations(campaigns, ({ one, many }) => ({
  workspace: one(workspaces, {
    fields: [campaigns.workspaceId],
    references: [workspaces.id],
  }),
  template: one(templates, {
    fields: [campaigns.templateId],
    references: [templates.id],
  }),
  templateRevision: one(templateRevisions, {
    fields: [campaigns.templateRevisionId],
    references: [templateRevisions.id],
  }),
  list: one(contactLists, {
    fields: [campaigns.listId],
    references: [contactLists.id],
  }),
  sendProvider: one(sendProviders, {
    fields: [campaigns.sendProviderId],
    references: [sendProviders.id],
  }),
  newsletter: one(newsletters, {
    fields: [campaigns.newsletterId],
    references: [newsletters.id],
  }),
  recipientSends: many(recipientSends),
}));
