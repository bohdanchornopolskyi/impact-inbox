import {
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from "@nestjs/common";
import { and, desc, eq } from "drizzle-orm";
import {
  contactLists,
  newsletters,
  sendProviders,
  templates,
  type Database,
} from "@repo/db";
import {
  type CampaignDetailData,
  type CreateNewsletterInput,
  type NewsletterData,
  type UpdateNewsletterInput,
} from "@repo/shared";
import { CampaignsService } from "src/campaigns/campaigns.service";
import { DATABASE_TOKEN } from "src/database/database.constants";

const CAMPAIGN_NAME_MAX_LENGTH = 255;

export function editionName(newsletterName: string, date: Date): string {
  const day = date.toLocaleDateString("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const suffix = `, ${day}`;
  const room = CAMPAIGN_NAME_MAX_LENGTH - suffix.length;
  return `${newsletterName.slice(0, room).trimEnd()}${suffix}`;
}

@Injectable()
export class NewslettersService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
    private readonly campaignsService: CampaignsService,
  ) {}

  listNewsletters(workspaceId: string): Promise<NewsletterData[]> {
    return this.selectNewsletters(workspaceId);
  }

  async getNewsletter(
    workspaceId: string,
    newsletterId: string,
  ): Promise<NewsletterData> {
    const [newsletter] = await this.selectNewsletters(
      workspaceId,
      newsletterId,
    );
    if (!newsletter) {
      throw new NotFoundException("Newsletter not found");
    }
    return newsletter;
  }

  async createNewsletter(
    workspaceId: string,
    dto: CreateNewsletterInput,
  ): Promise<NewsletterData> {
    await this.campaignsService.assertReferences(workspaceId, dto);
    const [created] = await this.db
      .insert(newsletters)
      .values({ ...dto, workspaceId })
      .returning({ id: newsletters.id });
    if (!created) {
      throw new InternalServerErrorException("Newsletter creation failed.");
    }
    return this.getNewsletter(workspaceId, created.id);
  }

  async updateNewsletter(
    workspaceId: string,
    newsletterId: string,
    dto: UpdateNewsletterInput,
  ): Promise<NewsletterData> {
    await this.getNewsletter(workspaceId, newsletterId);
    await this.campaignsService.assertReferences(workspaceId, dto);
    await this.db
      .update(newsletters)
      .set(dto)
      .where(this.isNewsletter(workspaceId, newsletterId));
    return this.getNewsletter(workspaceId, newsletterId);
  }

  async deleteNewsletter(
    workspaceId: string,
    newsletterId: string,
  ): Promise<void> {
    const deleted = await this.db
      .delete(newsletters)
      .where(this.isNewsletter(workspaceId, newsletterId))
      .returning({ id: newsletters.id });
    if (deleted.length === 0) {
      throw new NotFoundException("Newsletter not found");
    }
  }

  async createEdition(
    workspaceId: string,
    newsletterId: string,
  ): Promise<CampaignDetailData> {
    const { name, templateId, listId, sendProviderId, subject } =
      await this.getNewsletter(workspaceId, newsletterId);
    return this.campaignsService.createCampaign(
      workspaceId,
      {
        name: editionName(name, new Date()),
        templateId,
        listId,
        sendProviderId,
        subject,
      },
      newsletterId,
    );
  }

  private isNewsletter(workspaceId: string, newsletterId: string) {
    return and(
      eq(newsletters.id, newsletterId),
      eq(newsletters.workspaceId, workspaceId),
    );
  }

  private async selectNewsletters(
    workspaceId: string,
    newsletterId?: string,
  ): Promise<NewsletterData[]> {
    const rows = await this.db
      .select({
        newsletter: newsletters,
        templateName: templates.name,
        listName: contactLists.name,
        sendProviderName: sendProviders.name,
      })
      .from(newsletters)
      .innerJoin(templates, eq(templates.id, newsletters.templateId))
      .leftJoin(contactLists, eq(contactLists.id, newsletters.listId))
      .leftJoin(sendProviders, eq(sendProviders.id, newsletters.sendProviderId))
      .where(
        newsletterId
          ? this.isNewsletter(workspaceId, newsletterId)
          : eq(newsletters.workspaceId, workspaceId),
      )
      .orderBy(desc(newsletters.createdAt));
    return rows.map(({ newsletter, ...names }) => ({
      ...newsletter,
      ...names,
    }));
  }
}
