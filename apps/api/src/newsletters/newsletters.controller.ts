import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { type CampaignDetailData, type NewsletterData } from "@repo/shared";
import {
  CreateNewsletterDto,
  UpdateNewsletterDto,
} from "src/newsletters/dto/newsletters.dto";
import { NewslettersService } from "src/newsletters/newsletters.service";
import { WorkspaceRoles } from "src/workspaces/decorators/workspace-roles.decorator";
import { WorkspaceGuard } from "src/workspaces/guards/workspace.guard";

@Controller("workspaces/:id/newsletters")
@UseGuards(WorkspaceGuard)
export class NewslettersController {
  constructor(private readonly newslettersService: NewslettersService) {}

  @Get()
  list(@Param("id") workspaceId: string): Promise<NewsletterData[]> {
    return this.newslettersService.listNewsletters(workspaceId);
  }

  @Post()
  @WorkspaceRoles("admin", "owner")
  create(
    @Param("id") workspaceId: string,
    @Body() dto: CreateNewsletterDto,
  ): Promise<NewsletterData> {
    return this.newslettersService.createNewsletter(workspaceId, dto);
  }

  @Get(":newsletterId")
  getById(
    @Param("id") workspaceId: string,
    @Param("newsletterId", ParseUUIDPipe) newsletterId: string,
  ): Promise<NewsletterData> {
    return this.newslettersService.getNewsletter(workspaceId, newsletterId);
  }

  @Patch(":newsletterId")
  @WorkspaceRoles("admin", "owner")
  update(
    @Param("id") workspaceId: string,
    @Param("newsletterId", ParseUUIDPipe) newsletterId: string,
    @Body() dto: UpdateNewsletterDto,
  ): Promise<NewsletterData> {
    return this.newslettersService.updateNewsletter(
      workspaceId,
      newsletterId,
      dto,
    );
  }

  @Delete(":newsletterId")
  @WorkspaceRoles("admin", "owner")
  async delete(
    @Param("id") workspaceId: string,
    @Param("newsletterId", ParseUUIDPipe) newsletterId: string,
  ): Promise<{ success: true }> {
    await this.newslettersService.deleteNewsletter(workspaceId, newsletterId);
    return { success: true };
  }

  @Post(":newsletterId/editions")
  @WorkspaceRoles("admin", "owner")
  createEdition(
    @Param("id") workspaceId: string,
    @Param("newsletterId", ParseUUIDPipe) newsletterId: string,
  ): Promise<CampaignDetailData> {
    return this.newslettersService.createEdition(workspaceId, newsletterId);
  }
}
