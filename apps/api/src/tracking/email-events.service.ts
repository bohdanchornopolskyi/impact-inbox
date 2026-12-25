import { Inject, Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  contacts,
  emailEvents,
  recipientSends,
  type Database,
  type Transaction,
} from "@repo/db";
import {
  type BounceType,
  type EmailEventSource,
  type EmailEventType,
} from "@repo/shared";
import { DATABASE_TOKEN } from "src/database/database.constants";
import { reachesSoftBounceLimit } from "src/tracking/soft-bounce-limit";

export type NewEmailEvent = {
  recipientSendId: string;
  type: EmailEventType;
  bounceType?: BounceType;
  url?: string;
  source: EmailEventSource;
  occurredAt: Date;
};

// Shared by both sources, so an open counts once whoever reports it, and rows stay bounded.
function toRow(event: NewEmailEvent) {
  const { recipientSendId, type, bounceType, url } = event;
  const urlHash = url && createHash("sha256").update(url).digest("base64url");
  return {
    ...event,
    providerEventId: [recipientSendId, type, bounceType, urlHash]
      .filter(Boolean)
      .join(":"),
  };
}

@Injectable()
export class EmailEventsService {
  constructor(@Inject(DATABASE_TOKEN) private readonly db: Database) {}

  /** Saves deliveries, opens and clicks. Repeats are ignored. */
  async record(events: NewEmailEvent[]): Promise<void> {
    if (events.length > 0) {
      await this.db
        .insert(emailEvents)
        .values(events.map(toRow))
        .onConflictDoNothing({ target: emailEvents.providerEventId });
    }
  }

  /** Saves a bounce or complaint and suppresses the contact when it has to. */
  async recordFailure(
    recipient: { workspaceId: string; email: string },
    event: NewEmailEvent,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      // Matched by address: the contact may have been imported again or given a new email since.
      const [contact] = await tx
        .select({ id: contacts.id, suppressedAt: contacts.suppressedAt })
        .from(contacts)
        .where(
          and(
            eq(contacts.workspaceId, recipient.workspaceId),
            eq(contacts.email, recipient.email),
          ),
        )
        // Without the lock, two soft bounces at once could each miss the other.
        .for("no key update");
      const [saved] = await tx
        .insert(emailEvents)
        .values(toRow(event))
        .onConflictDoNothing({ target: emailEvents.providerEventId })
        .returning({ id: emailEvents.id });

      if (!saved || !contact || contact.suppressedAt) {
        return;
      }
      if (event.bounceType === "soft") {
        const history = await this.failureHistory(
          tx,
          contact.id,
          recipient.email,
        );
        if (!reachesSoftBounceLimit(history, saved.id)) {
          return;
        }
      }
      await tx
        .update(contacts)
        .set({ suppressedAt: new Date() })
        .where(eq(contacts.id, contact.id));
    });
  }

  private failureHistory(tx: Transaction, contactId: string, email: string) {
    return tx
      .select({
        id: emailEvents.id,
        bounceType: emailEvents.bounceType,
        occurredAt: emailEvents.occurredAt,
        sentAt: recipientSends.sentAt,
      })
      .from(emailEvents)
      .innerJoin(
        recipientSends,
        eq(recipientSends.id, emailEvents.recipientSendId),
      )
      .where(
        and(
          eq(recipientSends.contactId, contactId),
          eq(recipientSends.email, email),
          inArray(emailEvents.type, ["bounced", "complained"]),
        ),
      )
      .orderBy(asc(emailEvents.occurredAt), asc(emailEvents.id));
  }
}
