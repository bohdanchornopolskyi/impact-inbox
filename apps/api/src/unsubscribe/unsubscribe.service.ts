import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { and, eq, isNull, ne, or } from "drizzle-orm";
import {
  campaigns,
  contactLists,
  contacts,
  listMembers,
  recipientSends,
  workspaces,
  type Database,
  type Transaction,
} from "@repo/db";
import {
  TEST_UNSUBSCRIBE_TOKEN,
  type UnsubscribeInput,
  type UnsubscribePreviewData,
} from "@repo/shared";
import { maskEmail } from "src/contacts/contact.mapper";
import { DATABASE_TOKEN } from "src/database/database.constants";

const samplePreview: UnsubscribePreviewData = {
  emailMasked: "yo***@example.com",
  listName: "Sample list",
  workspaceName: "Sample workspace",
  listUnsubscribed: false,
  globalUnsubscribed: false,
};

@Injectable()
export class UnsubscribeService {
  constructor(@Inject(DATABASE_TOKEN) private readonly db: Database) {}

  async preview(token: string): Promise<UnsubscribePreviewData> {
    if (token === TEST_UNSUBSCRIBE_TOKEN) {
      return samplePreview;
    }

    return this.toPreview(await this.findSend(this.db, token));
  }

  async unsubscribe(input: UnsubscribeInput): Promise<UnsubscribePreviewData> {
    if (input.token === TEST_UNSUBSCRIBE_TOKEN) {
      return {
        ...samplePreview,
        listUnsubscribed: Boolean(input.list),
        globalUnsubscribed: Boolean(input.global),
      };
    }

    return this.db.transaction(async (tx) => {
      const send = await this.findSend(tx, input.token);
      const now = new Date();

      if (input.list && send.listId && send.contactId) {
        await tx
          .insert(listMembers)
          .values({
            listId: send.listId,
            contactId: send.contactId,
            status: "unsubscribed",
            unsubscribedAt: now,
          })
          .onConflictDoUpdate({
            target: [listMembers.listId, listMembers.contactId],
            set: { status: "unsubscribed", unsubscribedAt: now },
            setWhere: ne(listMembers.status, "unsubscribed"),
          });
      }

      if (input.global && send.contactId) {
        await tx
          .update(contacts)
          .set({ globalUnsubscribedAt: now })
          .where(
            and(
              eq(contacts.id, send.contactId),
              isNull(contacts.globalUnsubscribedAt),
            ),
          );
      }

      await tx
        .update(recipientSends)
        .set({ unsubscribedAt: now })
        .where(
          and(
            eq(recipientSends.id, send.id),
            isNull(recipientSends.unsubscribedAt),
          ),
        );

      return this.toPreview(await this.findSend(tx, input.token));
    });
  }

  private async findSend(db: Database | Transaction, token: string) {
    // Postgres rejects null bytes in text, which would surface as a 500.
    const [send] = token.includes("\0")
      ? []
      : await db
          .select({
            id: recipientSends.id,
            email: recipientSends.email,
            unsubscribedAt: recipientSends.unsubscribedAt,
            workspaceName: workspaces.name,
            listId: contactLists.id,
            listName: contactLists.name,
            contactId: contacts.id,
            globalUnsubscribedAt: contacts.globalUnsubscribedAt,
            membershipStatus: listMembers.status,
          })
          .from(recipientSends)
          .innerJoin(campaigns, eq(recipientSends.campaignId, campaigns.id))
          .innerJoin(workspaces, eq(campaigns.workspaceId, workspaces.id))
          .leftJoin(contactLists, eq(campaigns.listId, contactLists.id))
          // A deleted contact may have been imported again under a new id.
          .leftJoin(
            contacts,
            and(
              eq(contacts.workspaceId, campaigns.workspaceId),
              or(
                eq(contacts.id, recipientSends.contactId),
                and(
                  isNull(recipientSends.contactId),
                  eq(contacts.email, recipientSends.email),
                ),
              ),
            ),
          )
          .leftJoin(
            listMembers,
            and(
              eq(listMembers.listId, contactLists.id),
              eq(listMembers.contactId, contacts.id),
            ),
          )
          .where(eq(recipientSends.unsubscribeToken, token));

    if (!send) {
      throw new NotFoundException("Invalid unsubscribe link");
    }

    return send;
  }

  private toPreview(
    send: Awaited<ReturnType<UnsubscribeService["findSend"]>>,
  ): UnsubscribePreviewData {
    const optedOut = send.unsubscribedAt !== null;

    return {
      emailMasked: maskEmail(send.email),
      listName: send.listName,
      workspaceName: send.workspaceName,
      listUnsubscribed: send.membershipStatus
        ? send.membershipStatus === "unsubscribed"
        : optedOut,
      // Any opt-out makes a deleted contact start globally unsubscribed if it is added again.
      globalUnsubscribed: send.contactId
        ? send.globalUnsubscribedAt !== null
        : optedOut,
    };
  }
}
