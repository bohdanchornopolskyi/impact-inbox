import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { and, count, desc, eq, ilike, inArray } from "drizzle-orm";
import {
  campaigns,
  contactLists,
  recipientSends,
  sendProviders,
  templates,
  type CampaignsSelect,
  type Database,
} from "@repo/db";
import {
  normalizePhysicalAddress,
  type CampaignAudienceData,
  type CampaignData,
  type CampaignDetailData,
  type CreateCampaignInput,
  type ListCampaignsQuery,
  type PhysicalAddressData,
  type ScheduleCampaignInput,
  type TestSendResultData,
  type UpdateCampaignInput,
  type UserProfileData,
} from "@repo/shared";
import { CampaignReadinessService } from "src/campaigns/campaign-readiness.service";
import {
  CampaignSendStore,
  campaignUnchanged,
} from "src/campaigns/campaign-send.store";
import { SendQueueService } from "src/campaigns/send-queue.service";
import { copyName } from "src/common/names";
import { ContactListsService } from "src/contacts/contact-lists.service";
import { DATABASE_TOKEN } from "src/database/database.constants";
import { TestSendService } from "src/send-providers/test-send.service";
import { TemplatesService } from "src/templates/templates.service";

const CHANGED_MESSAGE = "The campaign was changed elsewhere. Reload and retry.";
const NOT_DRAFT_MESSAGE = "Only draft campaigns can be changed or deleted.";

function normalizeAddress(address: PhysicalAddressData | undefined) {
  return address ? normalizePhysicalAddress(address) : address;
}

@Injectable()
export class CampaignsService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
    private readonly templatesService: TemplatesService,
    private readonly contactListsService: ContactListsService,
    private readonly readiness: CampaignReadinessService,
    private readonly store: CampaignSendStore,
    private readonly queue: SendQueueService,
    private readonly testSendService: TestSendService,
  ) {}

  async listCampaigns(
    workspaceId: string,
    query: ListCampaignsQuery,
  ): Promise<CampaignData[]> {
    const rows = await this.db
      .select({
        campaign: campaigns,
        templateName: templates.name,
        listName: contactLists.name,
      })
      .from(campaigns)
      .innerJoin(templates, eq(templates.id, campaigns.templateId))
      .leftJoin(contactLists, eq(contactLists.id, campaigns.listId))
      .where(
        and(
          eq(campaigns.workspaceId, workspaceId),
          query.search ? ilike(campaigns.name, `%${query.search}%`) : undefined,
          query.status ? eq(campaigns.status, query.status) : undefined,
          query.newsletterId
            ? eq(campaigns.newsletterId, query.newsletterId)
            : undefined,
          query.templateId
            ? eq(campaigns.templateId, query.templateId)
            : undefined,
        ),
      )
      .orderBy(desc(campaigns.createdAt))
      .limit(query.limit ?? 50);

    return rows.map(({ campaign, ...names }) => ({
      id: campaign.id,
      workspaceId: campaign.workspaceId,
      name: campaign.name,
      status: campaign.status,
      templateId: campaign.templateId,
      listId: campaign.listId,
      newsletterId: campaign.newsletterId,
      scheduledAt: campaign.scheduledAt,
      startedAt: campaign.startedAt,
      sentAt: campaign.sentAt,
      createdAt: campaign.createdAt,
      updatedAt: campaign.updatedAt,
      ...names,
    }));
  }

  async getCampaign(
    workspaceId: string,
    campaignId: string,
  ): Promise<CampaignDetailData> {
    const [row] = await this.db
      .select({
        campaign: campaigns,
        templateName: templates.name,
        listName: contactLists.name,
        sendProviderName: sendProviders.name,
      })
      .from(campaigns)
      .innerJoin(templates, eq(templates.id, campaigns.templateId))
      .leftJoin(contactLists, eq(contactLists.id, campaigns.listId))
      .leftJoin(sendProviders, eq(sendProviders.id, campaigns.sendProviderId))
      .where(
        and(
          eq(campaigns.id, campaignId),
          eq(campaigns.workspaceId, workspaceId),
        ),
      );
    if (!row) {
      throw new NotFoundException("Campaign not found");
    }

    const counts = await this.db
      .select({ status: recipientSends.status, value: count() })
      .from(recipientSends)
      .where(eq(recipientSends.campaignId, campaignId))
      .groupBy(recipientSends.status);
    const recipientCounts = { queued: 0, sending: 0, sent: 0, failed: 0 };
    for (const { status, value } of counts) {
      recipientCounts[status] = Number(value);
    }

    const { campaign, ...names } = row;
    return { ...campaign, ...names, recipientCounts };
  }

  async createCampaign(
    workspaceId: string,
    dto: CreateCampaignInput,
    newsletterId?: string,
  ): Promise<CampaignDetailData> {
    await this.assertReferences(workspaceId, dto);
    return this.insertDraft({
      ...dto,
      workspaceId,
      newsletterId,
      physicalAddress: normalizeAddress(dto.physicalAddress),
    });
  }

  async updateCampaign(
    workspaceId: string,
    campaignId: string,
    dto: UpdateCampaignInput,
  ): Promise<CampaignDetailData> {
    await this.findCampaign(workspaceId, campaignId);
    await this.assertReferences(workspaceId, dto);

    const updated = await this.db
      .update(campaigns)
      .set({ ...dto, physicalAddress: normalizeAddress(dto.physicalAddress) })
      .where(this.isDraft(workspaceId, campaignId))
      .returning({ id: campaigns.id });
    if (updated.length === 0) {
      throw new ConflictException(NOT_DRAFT_MESSAGE);
    }
    return this.getCampaign(workspaceId, campaignId);
  }

  async deleteCampaign(workspaceId: string, campaignId: string): Promise<void> {
    await this.findCampaign(workspaceId, campaignId);
    const deleted = await this.db
      .delete(campaigns)
      .where(this.isDraft(workspaceId, campaignId))
      .returning({ id: campaigns.id });
    if (deleted.length === 0) {
      throw new ConflictException(NOT_DRAFT_MESSAGE);
    }
  }

  async getAudience(
    workspaceId: string,
    campaignId: string,
  ): Promise<CampaignAudienceData> {
    const { listId } = await this.findCampaign(workspaceId, campaignId);
    return { eligibleCount: await this.readiness.countEligible(listId) };
  }

  async sendCampaign(
    workspaceId: string,
    campaignId: string,
  ): Promise<CampaignDetailData> {
    const campaign = await this.findCampaign(workspaceId, campaignId);
    if (campaign.status !== "draft") {
      throw new ConflictException("Only draft campaigns can be sent.");
    }
    await this.queue.assertAvailable();
    const { sendProviderId } = await this.readiness.assertReady(campaign);

    if (!(await this.store.claimDraft(campaign, sendProviderId))) {
      throw new ConflictException(CHANGED_MESSAGE);
    }
    try {
      await this.queue.addCampaign(campaignId);
    } catch {
      // The job may still arrive later. It does nothing for a draft.
      if (await this.store.releaseDraft(campaign)) {
        throw new ServiceUnavailableException(
          "Sending isn't available right now. Try again in a few minutes.",
        );
      }
    }
    return this.getCampaign(workspaceId, campaignId);
  }

  async scheduleCampaign(
    workspaceId: string,
    campaignId: string,
    { scheduledAt }: ScheduleCampaignInput,
  ): Promise<CampaignDetailData> {
    const campaign = await this.findCampaign(workspaceId, campaignId);
    if (campaign.status !== "draft" && campaign.status !== "scheduled") {
      throw new ConflictException(
        "Only draft or scheduled campaigns can be scheduled.",
      );
    }
    const { sendProviderId } = await this.readiness.assertReady(campaign);

    const updated = await this.db
      .update(campaigns)
      .set({ status: "scheduled", scheduledAt, sendProviderId })
      .where(
        and(
          eq(campaigns.id, campaignId),
          inArray(campaigns.status, ["draft", "scheduled"]),
          campaignUnchanged(campaign),
        ),
      )
      .returning({ id: campaigns.id });
    if (updated.length === 0) {
      throw new ConflictException(CHANGED_MESSAGE);
    }
    return this.getCampaign(workspaceId, campaignId);
  }

  async cancelCampaign(
    workspaceId: string,
    campaignId: string,
  ): Promise<CampaignDetailData> {
    await this.findCampaign(workspaceId, campaignId);
    const updated = await this.db
      .update(campaigns)
      .set({ status: "draft", scheduledAt: null })
      .where(
        and(eq(campaigns.id, campaignId), eq(campaigns.status, "scheduled")),
      )
      .returning({ id: campaigns.id });
    if (updated.length === 0) {
      throw new ConflictException(
        "Only scheduled campaigns that haven't started can be cancelled.",
      );
    }
    return this.getCampaign(workspaceId, campaignId);
  }

  async duplicateCampaign(
    workspaceId: string,
    campaignId: string,
  ): Promise<CampaignDetailData> {
    const campaign = await this.findCampaign(workspaceId, campaignId);
    return this.insertDraft({
      workspaceId,
      name: copyName(campaign.name),
      templateId: campaign.templateId,
      listId: campaign.listId,
      sendProviderId: campaign.sendProviderId,
      newsletterId: campaign.newsletterId,
      subject: campaign.subject,
      fromName: campaign.fromName,
      fromEmail: campaign.fromEmail,
      replyTo: campaign.replyTo,
      physicalAddress: campaign.physicalAddress,
    });
  }

  async testSend(
    workspaceId: string,
    campaignId: string,
    user: UserProfileData,
    contactId?: string,
  ): Promise<TestSendResultData> {
    const campaign = await this.findCampaign(workspaceId, campaignId);
    const { content } = await this.templatesService.getTemplate(
      workspaceId,
      campaign.templateId,
    );
    return this.testSendService.sendTest({
      workspaceId,
      user,
      content,
      contactId,
      sendProviderId: campaign.sendProviderId,
      subject: campaign.subject,
      fromName: campaign.fromName,
      fromEmail: campaign.fromEmail,
      replyTo: campaign.replyTo,
      physicalAddress: campaign.physicalAddress,
    });
  }

  private async insertDraft(
    values: typeof campaigns.$inferInsert,
  ): Promise<CampaignDetailData> {
    const [created] = await this.db
      .insert(campaigns)
      .values(values)
      .returning({ id: campaigns.id });
    if (!created) {
      throw new InternalServerErrorException("Campaign creation failed.");
    }
    return this.getCampaign(values.workspaceId, created.id);
  }

  async assertReferences(
    workspaceId: string,
    { templateId, listId, sendProviderId }: Partial<CreateCampaignInput>,
  ): Promise<void> {
    if (templateId) {
      const template = await this.templatesService.getTemplate(
        workspaceId,
        templateId,
      );
      if (template.archivedAt) {
        throw new BadRequestException("The template is archived.");
      }
    }
    if (listId) {
      await this.contactListsService.findList(workspaceId, listId);
    }
    if (sendProviderId) {
      const [provider] = await this.db
        .select({ id: sendProviders.id })
        .from(sendProviders)
        .where(
          and(
            eq(sendProviders.id, sendProviderId),
            eq(sendProviders.workspaceId, workspaceId),
          ),
        );
      if (!provider) {
        throw new NotFoundException("Send provider not found");
      }
    }
  }

  private isDraft(workspaceId: string, campaignId: string) {
    return and(
      eq(campaigns.id, campaignId),
      eq(campaigns.workspaceId, workspaceId),
      eq(campaigns.status, "draft"),
    );
  }

  private async findCampaign(
    workspaceId: string,
    campaignId: string,
  ): Promise<CampaignsSelect> {
    const [campaign] = await this.db
      .select()
      .from(campaigns)
      .where(
        and(
          eq(campaigns.id, campaignId),
          eq(campaigns.workspaceId, workspaceId),
        ),
      );
    if (!campaign) {
      throw new NotFoundException("Campaign not found");
    }
    return campaign;
  }
}
