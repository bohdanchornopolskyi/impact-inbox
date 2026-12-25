import { Inject, Injectable } from "@nestjs/common";
import {
  and,
  asc,
  eq,
  exists,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import {
  campaigns,
  contactLists,
  contacts,
  listMembers,
  recipientSends,
  templateRevisions,
  workspaces,
  type CampaignsSelect,
  type ContactsSelect,
  type Database,
  type RecipientSendsSelect,
} from "@repo/db";
import {
  type PhysicalAddressData,
  type TemplateContentData,
} from "@repo/shared";
import { isEligible } from "src/campaigns/campaign-audience";
import { DATABASE_TOKEN } from "src/database/database.constants";
import { TemplateRevisionsService } from "src/templates/template-revisions.service";

export type QueuedRecipient = {
  recipient: RecipientSendsSelect;
  campaign: CampaignsSelect;
  workspaceName: string;
  workspaceAddress: PhysicalAddressData;
  listName: string | null;
  /** `null` when the contact was deleted or may no longer be emailed. */
  contact: ContactsSelect | null;
};

/** Rows written elsewhere can carry microseconds, which a JS date can't match. */
function campaignUnchanged(campaign: CampaignsSelect) {
  return sql`date_trunc('milliseconds', ${campaigns.updatedAt}) = ${sql.param(campaign.updatedAt, campaigns.updatedAt)}`;
}

/** Every status change of a campaign. Each one is a single conditional write. */
@Injectable()
export class CampaignSendStore {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
    private readonly templateRevisionsService: TemplateRevisionsService,
  ) {}

  async claimDraft(
    campaign: CampaignsSelect,
    sendProviderId: string,
  ): Promise<boolean> {
    const rows = await this.db
      .update(campaigns)
      .set({ status: "sending", startedAt: new Date(), sendProviderId })
      .where(
        and(
          eq(campaigns.id, campaign.id),
          eq(campaigns.status, "draft"),
          campaignUnchanged(campaign),
        ),
      )
      .returning({ id: campaigns.id });
    return rows.length > 0;
  }

  /** Undoes `claimDraft` unless a worker has already started on the campaign. */
  async releaseDraft(campaign: CampaignsSelect): Promise<boolean> {
    const rows = await this.db
      .update(campaigns)
      .set({
        status: "draft",
        startedAt: null,
        sendProviderId: campaign.sendProviderId,
      })
      .where(
        and(
          eq(campaigns.id, campaign.id),
          eq(campaigns.status, "sending"),
          isNull(campaigns.templateRevisionId),
          isNull(campaigns.failureReason),
        ),
      )
      .returning({ id: campaigns.id });
    return rows.length > 0;
  }

  async schedule(
    campaign: CampaignsSelect,
    scheduledAt: Date,
    sendProviderId: string,
  ): Promise<boolean> {
    const rows = await this.db
      .update(campaigns)
      .set({ status: "scheduled", scheduledAt, sendProviderId })
      .where(
        and(
          eq(campaigns.id, campaign.id),
          inArray(campaigns.status, ["draft", "scheduled"]),
          campaignUnchanged(campaign),
        ),
      )
      .returning({ id: campaigns.id });
    return rows.length > 0;
  }

  async cancelSchedule(campaignId: string): Promise<boolean> {
    const rows = await this.db
      .update(campaigns)
      .set({ status: "draft", scheduledAt: null })
      .where(
        and(eq(campaigns.id, campaignId), eq(campaigns.status, "scheduled")),
      )
      .returning({ id: campaigns.id });
    return rows.length > 0;
  }

  async claimDue(now: Date): Promise<string[]> {
    const rows = await this.db
      .update(campaigns)
      .set({ status: "sending", startedAt: now })
      .where(
        and(eq(campaigns.status, "scheduled"), lte(campaigns.scheduledAt, now)),
      )
      .returning({ id: campaigns.id });
    return rows.map(({ id }) => id);
  }

  /** Sending campaigns where nothing has happened since `before`. */
  async findStalled(before: Date): Promise<string[]> {
    const rows = await this.db
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(
        and(
          eq(campaigns.status, "sending"),
          lt(campaigns.updatedAt, before),
          notExists(
            this.db
              .select({ id: recipientSends.id })
              .from(recipientSends)
              .where(
                and(
                  eq(recipientSends.campaignId, campaigns.id),
                  gte(recipientSends.updatedAt, before),
                ),
              ),
          ),
        ),
      );
    return rows.map(({ id }) => id);
  }

  /** Loads a sending campaign and restarts its stall timer. */
  async touchSending(campaignId: string): Promise<CampaignsSelect | undefined> {
    const [campaign] = await this.db
      .update(campaigns)
      .set({ updatedAt: new Date() })
      .where(and(eq(campaigns.id, campaignId), eq(campaigns.status, "sending")))
      .returning();
    return campaign;
  }

  /** Pins the revision and creates every recipient in one transaction, once. */
  async pinAudience(campaignId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [campaign] = await tx
        .select()
        .from(campaigns)
        .where(
          and(
            eq(campaigns.id, campaignId),
            eq(campaigns.status, "sending"),
            isNull(campaigns.templateRevisionId),
          ),
        )
        .for("update");
      if (!campaign) {
        return;
      }

      const templateRevisionId =
        await this.templateRevisionsService.pinWorkingCopy(
          tx,
          campaign.templateId,
        );
      const now = new Date().toISOString();
      await tx.execute(sql`
        insert into ${recipientSends}
          (campaign_id, contact_id, email, unsubscribe_token, created_at, updated_at)
        select ${campaign.id}::uuid, ${contacts.id}, ${contacts.email},
          gen_random_uuid()::text, ${now}::timestamp, ${now}::timestamp
        from ${listMembers}
        inner join ${contacts} on ${isEligible}
        where ${listMembers.listId} = ${campaign.listId}::uuid
        on conflict do nothing
      `);
      await tx
        .update(campaigns)
        .set({ templateRevisionId })
        .where(eq(campaigns.id, campaign.id));
    });
  }

  async *queuedRecipientIds(campaignId: string): AsyncGenerator<string[]> {
    const batchSize = 1000;
    let after: string | undefined;
    for (;;) {
      const rows = await this.db
        .select({ id: recipientSends.id })
        .from(recipientSends)
        .where(
          and(
            eq(recipientSends.campaignId, campaignId),
            eq(recipientSends.status, "queued"),
            after ? gt(recipientSends.id, after) : undefined,
          ),
        )
        .orderBy(asc(recipientSends.id))
        .limit(batchSize);
      if (rows.length > 0) {
        yield rows.map(({ id }) => id);
      }
      after = rows.at(-1)?.id;
      if (rows.length < batchSize) {
        return;
      }
    }
  }

  async findQueuedRecipient(
    recipientSendId: string,
  ): Promise<QueuedRecipient | undefined> {
    const [row] = await this.db
      .select({
        recipient: recipientSends,
        campaign: campaigns,
        workspaceName: workspaces.name,
        workspaceAddress: workspaces.physicalAddress,
        listName: contactLists.name,
        contact: contacts,
        membershipId: listMembers.id,
      })
      .from(recipientSends)
      .innerJoin(campaigns, eq(campaigns.id, recipientSends.campaignId))
      .innerJoin(workspaces, eq(workspaces.id, campaigns.workspaceId))
      .leftJoin(contactLists, eq(contactLists.id, campaigns.listId))
      .leftJoin(contacts, eq(contacts.id, recipientSends.contactId))
      .leftJoin(
        listMembers,
        and(eq(listMembers.listId, campaigns.listId), isEligible),
      )
      .where(
        and(
          eq(recipientSends.id, recipientSendId),
          eq(recipientSends.status, "queued"),
          eq(campaigns.status, "sending"),
        ),
      );
    if (!row) {
      return undefined;
    }
    const { membershipId, contact, ...rest } = row;
    return { ...rest, contact: membershipId ? contact : null };
  }

  async findRevisionContent(revisionId: string): Promise<TemplateContentData> {
    const [revision] = await this.db
      .select({ content: templateRevisions.content })
      .from(templateRevisions)
      .where(eq(templateRevisions.id, revisionId));
    if (!revision) {
      throw new Error(`Template revision ${revisionId} not found`);
    }
    return revision.content;
  }

  /** Only the caller that gets `true` may deliver. Eligibility is checked in the same write. */
  async claimRecipient(recipientSendId: string): Promise<boolean> {
    const rows = await this.db
      .update(recipientSends)
      .set({ status: "sending" })
      .where(
        and(
          eq(recipientSends.id, recipientSendId),
          eq(recipientSends.status, "queued"),
          exists(
            this.db
              .select({ id: listMembers.id })
              .from(campaigns)
              .innerJoin(listMembers, eq(listMembers.listId, campaigns.listId))
              .innerJoin(contacts, isEligible)
              .where(
                and(
                  eq(campaigns.id, recipientSends.campaignId),
                  eq(campaigns.status, "sending"),
                  eq(contacts.id, recipientSends.contactId),
                ),
              ),
          ),
        ),
      )
      .returning({ id: recipientSends.id });
    return rows.length > 0;
  }

  /** Only safe when the provider certainly sent nothing. */
  async releaseRecipient(recipientSendId: string): Promise<void> {
    await this.db
      .update(recipientSends)
      .set({ status: "queued" })
      .where(
        and(
          eq(recipientSends.id, recipientSendId),
          eq(recipientSends.status, "sending"),
        ),
      );
  }

  async markSent(
    recipientSendId: string,
    providerMessageId: string,
  ): Promise<void> {
    await this.db
      .update(recipientSends)
      .set({
        status: "sent",
        providerMessageId,
        sentAt: new Date(),
        error: null,
      })
      .where(eq(recipientSends.id, recipientSendId));
  }

  async markFailed(recipientSendId: string, error: string): Promise<void> {
    await this.db
      .update(recipientSends)
      .set({ status: "failed", error })
      .where(
        and(
          eq(recipientSends.id, recipientSendId),
          eq(recipientSends.status, "sending"),
        ),
      );
  }

  async dropQueued(recipientSendId: string): Promise<void> {
    await this.db
      .delete(recipientSends)
      .where(
        and(
          eq(recipientSends.id, recipientSendId),
          eq(recipientSends.status, "queued"),
        ),
      );
  }

  /** Fails recipients claimed before `before` and returns their campaigns. */
  async failInterrupted(before: Date, error: string): Promise<string[]> {
    const rows = await this.db
      .update(recipientSends)
      .set({ status: "failed", error })
      .where(
        and(
          eq(recipientSends.status, "sending"),
          lt(recipientSends.updatedAt, before),
          inArray(
            recipientSends.campaignId,
            this.db
              .select({ id: campaigns.id })
              .from(campaigns)
              .where(eq(campaigns.status, "sending")),
          ),
        ),
      )
      .returning({ campaignId: recipientSends.campaignId });
    return [...new Set(rows.map(({ campaignId }) => campaignId))];
  }

  /** Stops the campaign: whatever is still queued fails with the same reason. */
  async failQueued(campaignId: string, reason: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [campaign] = await tx
        .update(campaigns)
        .set({ failureReason: reason })
        .where(
          and(eq(campaigns.id, campaignId), eq(campaigns.status, "sending")),
        )
        .returning({ id: campaigns.id });
      if (!campaign) {
        return;
      }
      await tx
        .update(recipientSends)
        .set({ status: "failed", error: reason })
        .where(
          and(
            eq(recipientSends.campaignId, campaignId),
            eq(recipientSends.status, "queued"),
          ),
        );
    });
  }

  /** Closes the campaign once no recipient is queued or sending. Safe to call from any worker. */
  async finalise(campaignId: string): Promise<void> {
    const recipientsWith = (...statuses: RecipientSendsSelect["status"][]) =>
      this.db
        .select({ id: recipientSends.id })
        .from(recipientSends)
        .where(
          and(
            eq(recipientSends.campaignId, campaignId),
            inArray(recipientSends.status, statuses),
          ),
        );
    const anySent = exists(recipientsWith("sent"));
    const firstError = this.db
      .select({ error: recipientSends.error })
      .from(recipientSends)
      .where(
        and(
          eq(recipientSends.campaignId, campaignId),
          eq(recipientSends.status, "failed"),
          isNotNull(recipientSends.error),
        ),
      )
      .limit(1);

    await this.db
      .update(campaigns)
      .set({
        status: sql`case when ${anySent} then 'sent' else 'failed' end`,
        sentAt: sql`case when ${anySent} then ${sql.param(new Date(), campaigns.sentAt)}::timestamp end`,
        failureReason: sql`case when ${anySent} then ${campaigns.failureReason} else coalesce(${campaigns.failureReason}, 'No email could be sent. ' || (${firstError}), 'No one on the contact list could receive this email.') end`,
      })
      .where(
        and(
          eq(campaigns.id, campaignId),
          eq(campaigns.status, "sending"),
          or(
            isNotNull(campaigns.templateRevisionId),
            isNotNull(campaigns.failureReason),
          ),
          notExists(recipientsWith("queued", "sending")),
        ),
      );
  }
}
