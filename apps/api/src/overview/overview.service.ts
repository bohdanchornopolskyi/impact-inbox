import { Inject, Injectable } from "@nestjs/common";
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import {
  campaigns,
  contactLists,
  contacts,
  listMembers,
  templates,
  type Database,
} from "@repo/db";
import { type WorkspaceOverviewData } from "@repo/shared";
import { DATABASE_TOKEN } from "src/database/database.constants";

const LARGEST_LISTS = 4;

@Injectable()
export class OverviewService {
  constructor(@Inject(DATABASE_TOKEN) private readonly db: Database) {}

  async get(workspaceId: string): Promise<WorkspaceOverviewData> {
    const [contactCounts, templateCount, campaignCount, listCount, largest] =
      await Promise.all([
        this.countContacts(workspaceId),
        this.db.$count(
          templates,
          and(
            eq(templates.workspaceId, workspaceId),
            isNull(templates.archivedAt),
          ),
        ),
        this.db.$count(campaigns, eq(campaigns.workspaceId, workspaceId)),
        this.db.$count(contactLists, eq(contactLists.workspaceId, workspaceId)),
        this.findLargestLists(workspaceId),
      ]);

    return {
      contacts: contactCounts,
      templates: templateCount,
      campaigns: campaignCount,
      lists: { total: listCount, largest },
    };
  }

  private async countContacts(
    workspaceId: string,
  ): Promise<WorkspaceOverviewData["contacts"]> {
    const isSuppressed = sql`${contacts.suppressedAt} is not null`;
    const isUnsubscribed = sql`${contacts.globalUnsubscribedAt} is not null`;
    const [counts] = await this.db
      .select({
        total: count(),
        active: sql<number>`(count(*) filter (where not ${isSuppressed} and not ${isUnsubscribed}))::int`,
        unsubscribed: sql<number>`(count(*) filter (where not ${isSuppressed} and ${isUnsubscribed}))::int`,
        suppressed: sql<number>`(count(*) filter (where ${isSuppressed}))::int`,
      })
      .from(contacts)
      .where(eq(contacts.workspaceId, workspaceId));
    return counts!;
  }

  private findLargestLists(
    workspaceId: string,
  ): Promise<WorkspaceOverviewData["lists"]["largest"]> {
    return this.db
      .select({
        id: contactLists.id,
        name: contactLists.name,
        memberCount: count(listMembers.id),
      })
      .from(contactLists)
      .leftJoin(listMembers, eq(listMembers.listId, contactLists.id))
      .where(eq(contactLists.workspaceId, workspaceId))
      .groupBy(contactLists.id)
      .orderBy(desc(count(listMembers.id)), contactLists.name, contactLists.id)
      .limit(LARGEST_LISTS);
  }
}
