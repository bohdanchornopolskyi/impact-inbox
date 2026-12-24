import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import {
  type BounceType,
  type EmailEventSource,
  type EmailEventType,
} from "@repo/shared";
import { recipientSends } from "./recipient-sends";

export const emailEvents = pgTable(
  "email_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    recipientSendId: uuid("recipient_send_id")
      .notNull()
      .references(() => recipientSends.id, { onDelete: "cascade" }),
    type: text("type").$type<EmailEventType>().notNull(),
    bounceType: text("bounce_type").$type<BounceType>(),
    url: text("url"),
    source: text("source").$type<EmailEventSource>().notNull(),
    providerEventId: text("provider_event_id").unique(),
    occurredAt: timestamp("occurred_at").notNull(),
  },
  (t) => [
    index("email_events_recipient_send_type_idx").on(t.recipientSendId, t.type),
  ],
);

export const emailEventsRelations = relations(emailEvents, ({ one }) => ({
  recipientSend: one(recipientSends, {
    fields: [emailEvents.recipientSendId],
    references: [recipientSends.id],
  }),
}));
