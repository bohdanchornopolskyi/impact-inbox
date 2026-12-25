import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { and, eq, sql, type SQL } from "drizzle-orm";
import {
  campaigns,
  emailEvents,
  recipientSends,
  templates,
  type Database,
} from "@repo/db";
import {
  type CampaignAnalyticsData,
  type EmailEventType,
  type EngagementStatsData,
  type TemplateAnalyticsData,
} from "@repo/shared";
import { DATABASE_TOKEN } from "src/database/database.constants";

function hasEvent(type: EmailEventType) {
  return sql<boolean>`coalesce(bool_or(${emailEvents.type} = ${type}), false)`;
}

function countWhere(condition: SQL.Aliased<boolean>) {
  return sql<number>`(count(*) filter (where ${condition}))::int`;
}

function total(value: SQL.Aliased<number>) {
  return sql<number>`coalesce(sum(${value}), 0)::int`;
}

@Injectable()
export class AnalyticsService {
  constructor(@Inject(DATABASE_TOKEN) private readonly db: Database) {}

  async getCampaignAnalytics(
    workspaceId: string,
    campaignId: string,
  ): Promise<CampaignAnalyticsData> {
    const scope = and(
      eq(campaigns.id, campaignId),
      eq(campaigns.workspaceId, workspaceId),
    );
    const [campaign] = await this.db
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(scope);
    if (!campaign) {
      throw new NotFoundException("Campaign not found");
    }
    return { campaignId, ...(await this.countEngagement(scope)) };
  }

  async getTemplateAnalytics(
    workspaceId: string,
    templateId: string,
  ): Promise<TemplateAnalyticsData> {
    const [template] = await this.db
      .select({ id: templates.id })
      .from(templates)
      .where(
        and(
          eq(templates.id, templateId),
          eq(templates.workspaceId, workspaceId),
        ),
      );
    if (!template) {
      throw new NotFoundException("Template not found");
    }
    const stats = await this.countEngagement(
      and(
        eq(campaigns.templateId, templateId),
        eq(campaigns.workspaceId, workspaceId),
      ),
    );
    return { templateId, ...stats };
  }

  /** Counts recipient sends, not events. Everything after `failed` is out of the sent ones. */
  private async countEngagement(
    scope: SQL | undefined,
  ): Promise<EngagementStatsData> {
    const perSend = this.db
      .select({
        campaignId: recipientSends.campaignId,
        isSent: sql<boolean>`${recipientSends.status} = 'sent'`.as("is_sent"),
        isFailed: sql<boolean>`${recipientSends.status} = 'failed'`.as(
          "is_failed",
        ),
        isUnsubscribed:
          sql<boolean>`${recipientSends.status} = 'sent' and ${recipientSends.unsubscribedAt} is not null`.as(
            "is_unsubscribed",
          ),
        isDelivered: hasEvent("delivered").as("is_delivered"),
        isOpened: hasEvent("opened").as("is_opened"),
        isClicked: hasEvent("clicked").as("is_clicked"),
        isBounced: hasEvent("bounced").as("is_bounced"),
        isComplained: hasEvent("complained").as("is_complained"),
      })
      .from(recipientSends)
      .innerJoin(campaigns, eq(campaigns.id, recipientSends.campaignId))
      .leftJoin(
        emailEvents,
        and(
          eq(emailEvents.recipientSendId, recipientSends.id),
          eq(recipientSends.status, "sent"),
        ),
      )
      .where(scope)
      .groupBy(recipientSends.id)
      .as("per_send");

    const perCampaign = this.db
      .select({
        recipients: sql<number>`count(*)::int`.as("recipients"),
        sent: countWhere(perSend.isSent).as("sent"),
        failed: countWhere(perSend.isFailed).as("failed"),
        // Only providers send these three, so one of them proves reports arrive.
        reportedSends:
          sql<number>`case when bool_or(${perSend.isDelivered} or ${perSend.isBounced} or ${perSend.isComplained}) then ${countWhere(perSend.isSent)} else 0 end`.as(
            "reported_sends",
          ),
        delivered: countWhere(perSend.isDelivered).as("delivered"),
        uniqueOpens: countWhere(perSend.isOpened).as("unique_opens"),
        uniqueClicks: countWhere(perSend.isClicked).as("unique_clicks"),
        bounces: countWhere(perSend.isBounced).as("bounces"),
        complaints: countWhere(perSend.isComplained).as("complaints"),
        unsubscribes: countWhere(perSend.isUnsubscribed).as("unsubscribes"),
      })
      .from(perSend)
      .groupBy(perSend.campaignId)
      .as("per_campaign");

    const [stats] = await this.db
      .select({
        recipients: total(perCampaign.recipients),
        sent: total(perCampaign.sent),
        failed: total(perCampaign.failed),
        reportedSends: total(perCampaign.reportedSends),
        delivered: total(perCampaign.delivered),
        uniqueOpens: total(perCampaign.uniqueOpens),
        uniqueClicks: total(perCampaign.uniqueClicks),
        bounces: total(perCampaign.bounces),
        complaints: total(perCampaign.complaints),
        unsubscribes: total(perCampaign.unsubscribes),
      })
      .from(perCampaign);

    return withUnknowns(stats!);
  }
}

type Counts = { [Key in keyof EngagementStatsData]: number };

/** Turns zeros that only mean "nobody told us" into `null`. */
export function withUnknowns(counts: Counts): EngagementStatsData {
  if (counts.reportedSends === 0) {
    return { ...counts, delivered: null, bounces: null, complaints: null };
  }
  // A webhook can be subscribed to bounces only, so 0 delivered needs every email to have bounced.
  const deliveredIsKnown =
    counts.delivered > 0 || counts.bounces >= counts.reportedSends;
  return { ...counts, delivered: deliveredIsKnown ? counts.delivered : null };
}
