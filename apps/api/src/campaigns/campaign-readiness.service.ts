import {
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { and, count, eq } from "drizzle-orm";
import {
  contacts,
  listMembers,
  templates,
  workspaces,
  type CampaignsSelect,
  type Database,
} from "@repo/db";
import { formatPhysicalAddress, isPlaceholderAddress } from "@repo/shared";
import { PlanLimitsService } from "src/billing/plan-limits.service";
import { isEligible } from "src/campaigns/campaign-audience";
import {
  SEND_PROVIDER_LOOKUP,
  type SendProviderLookup,
} from "src/campaigns/send-provider-lookup";
import { DATABASE_TOKEN } from "src/database/database.constants";

export function isClientError(error: unknown): error is HttpException {
  return error instanceof HttpException && error.getStatus() < 500;
}

@Injectable()
export class CampaignReadinessService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
    @Inject(SEND_PROVIDER_LOOKUP)
    private readonly sendProviders: SendProviderLookup,
    private readonly planLimitsService: PlanLimitsService,
  ) {}

  async countEligible(listId: string | null): Promise<number> {
    if (!listId) {
      return 0;
    }
    const [result] = await this.db
      .select({ value: count() })
      .from(listMembers)
      .innerJoin(contacts, isEligible)
      .where(eq(listMembers.listId, listId));
    return Number(result?.value ?? 0);
  }

  /** Throws one error that lists every problem, and returns the provider that would be used. */
  async assertReady(
    campaign: CampaignsSelect,
  ): Promise<{ sendProviderId: string }> {
    const [context] = await this.db
      .select({
        organizationId: workspaces.organizationId,
        workspaceAddress: workspaces.physicalAddress,
        templateContent: templates.content,
        templateArchivedAt: templates.archivedAt,
      })
      .from(workspaces)
      .innerJoin(
        templates,
        and(
          eq(templates.workspaceId, workspaces.id),
          eq(templates.id, campaign.templateId),
        ),
      )
      .where(eq(workspaces.id, campaign.workspaceId));
    if (!context) {
      throw new NotFoundException("Template not found");
    }

    const problems: string[] = [];
    if (context.templateArchivedAt) {
      problems.push("The template is archived.");
    }

    const eligibleCount = await this.countEligible(campaign.listId);
    if (!campaign.listId) {
      problems.push("The campaign has no contact list.");
    } else if (eligibleCount === 0) {
      problems.push("No one on the contact list can receive this email.");
    }

    let sendProviderId = "";
    try {
      ({ sendProviderId } = await this.sendProviders.getForSending(
        campaign.workspaceId,
        campaign.sendProviderId,
      ));
    } catch (error) {
      if (!isClientError(error)) {
        throw error;
      }
      problems.push(error.message);
    }

    const address = formatPhysicalAddress(
      campaign.physicalAddress ?? context.workspaceAddress,
    );
    if (!address.trim() || isPlaceholderAddress(address)) {
      problems.push(
        "There is no postal address. Add one to the campaign or in workspace settings.",
      );
    }

    const subject =
      campaign.subject ?? context.templateContent.settings.subject ?? "";
    if (!subject.trim()) {
      problems.push("The campaign has no subject line.");
    }

    if (problems.length > 0) {
      throw new BadRequestException({
        message: problems.join(" "),
        details: problems,
      });
    }

    await this.planLimitsService.assertCanSend(
      context.organizationId,
      eligibleCount,
    );
    return { sendProviderId };
  }
}
