import {
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { type RecipientSendStatus } from "@repo/shared";
import { campaigns } from "../campaign/campaigns";
import { contacts } from "../contact/contacts";
import { timestamps } from "../_helpers";
import { emailEvents } from "./email-events";

export const recipientSends = pgTable(
  "recipient_sends",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id").references(() => contacts.id, {
      onDelete: "set null",
    }),
    email: text("email").notNull(),
    unsubscribeToken: text("unsubscribe_token").notNull().unique(),
    providerMessageId: text("provider_message_id"),
    status: text("status")
      .$type<RecipientSendStatus>()
      .notNull()
      .default("queued"),
    error: text("error"),
    sentAt: timestamp("sent_at"),
    unsubscribedAt: timestamp("unsubscribed_at"),
    ...timestamps,
  },
  (t) => [
    unique("recipient_sends_campaign_contact_unique").on(
      t.campaignId,
      t.contactId,
    ),
    index("recipient_sends_campaign_status_idx").on(t.campaignId, t.status),
    index("recipient_sends_contact_id_idx").on(t.contactId),
    index("recipient_sends_provider_message_id_idx").on(t.providerMessageId),
  ],
);

export const recipientSendsRelations = relations(
  recipientSends,
  ({ one, many }) => ({
    campaign: one(campaigns, {
      fields: [recipientSends.campaignId],
      references: [campaigns.id],
    }),
    contact: one(contacts, {
      fields: [recipientSends.contactId],
      references: [contacts.id],
    }),
    events: many(emailEvents),
  }),
);
