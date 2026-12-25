import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  type CampaignAudienceData,
  type CampaignData,
  type CampaignDetailData,
  type TestSendResultData,
  type UserProfileData,
} from "@repo/shared";
import { CurrentUser } from "src/auth/decorators/current-user.decorator";
import { CampaignsService } from "src/campaigns/campaigns.service";
import {
  CampaignTestSendDto,
  CreateCampaignDto,
  ListCampaignsQueryDto,
  ScheduleCampaignDto,
  UpdateCampaignDto,
} from "src/campaigns/dto/campaigns.dto";
import { WorkspaceRoles } from "src/workspaces/decorators/workspace-roles.decorator";
import { WorkspaceGuard } from "src/workspaces/guards/workspace.guard";

@Controller("workspaces/:id/campaigns")
@UseGuards(WorkspaceGuard)
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get()
  list(
    @Param("id") workspaceId: string,
    @Query() query: ListCampaignsQueryDto,
  ): Promise<CampaignData[]> {
    return this.campaignsService.listCampaigns(workspaceId, query);
  }

  @Post()
  @WorkspaceRoles("admin", "owner")
  create(
    @Param("id") workspaceId: string,
    @Body() dto: CreateCampaignDto,
  ): Promise<CampaignDetailData> {
    return this.campaignsService.createCampaign(workspaceId, dto);
  }

  @Get(":campaignId")
  getById(
    @Param("id") workspaceId: string,
    @Param("campaignId", ParseUUIDPipe) campaignId: string,
  ): Promise<CampaignDetailData> {
    return this.campaignsService.getCampaign(workspaceId, campaignId);
  }

  @Patch(":campaignId")
  @WorkspaceRoles("admin", "owner")
  update(
    @Param("id") workspaceId: string,
    @Param("campaignId", ParseUUIDPipe) campaignId: string,
    @Body() dto: UpdateCampaignDto,
  ): Promise<CampaignDetailData> {
    return this.campaignsService.updateCampaign(workspaceId, campaignId, dto);
  }

  @Delete(":campaignId")
  @WorkspaceRoles("admin", "owner")
  async delete(
    @Param("id") workspaceId: string,
    @Param("campaignId", ParseUUIDPipe) campaignId: string,
  ): Promise<{ success: true }> {
    await this.campaignsService.deleteCampaign(workspaceId, campaignId);
    return { success: true };
  }

  @Get(":campaignId/audience")
  audience(
    @Param("id") workspaceId: string,
    @Param("campaignId", ParseUUIDPipe) campaignId: string,
  ): Promise<CampaignAudienceData> {
    return this.campaignsService.getAudience(workspaceId, campaignId);
  }

  @Post(":campaignId/send")
  @HttpCode(202)
  @WorkspaceRoles("admin", "owner")
  send(
    @Param("id") workspaceId: string,
    @Param("campaignId", ParseUUIDPipe) campaignId: string,
  ): Promise<CampaignDetailData> {
    return this.campaignsService.sendCampaign(workspaceId, campaignId);
  }

  @Post(":campaignId/schedule")
  @WorkspaceRoles("admin", "owner")
  schedule(
    @Param("id") workspaceId: string,
    @Param("campaignId", ParseUUIDPipe) campaignId: string,
    @Body() dto: ScheduleCampaignDto,
  ): Promise<CampaignDetailData> {
    return this.campaignsService.scheduleCampaign(workspaceId, campaignId, dto);
  }

  @Post(":campaignId/cancel")
  @WorkspaceRoles("admin", "owner")
  cancel(
    @Param("id") workspaceId: string,
    @Param("campaignId", ParseUUIDPipe) campaignId: string,
  ): Promise<CampaignDetailData> {
    return this.campaignsService.cancelCampaign(workspaceId, campaignId);
  }

  @Post(":campaignId/duplicate")
  @WorkspaceRoles("admin", "owner")
  duplicate(
    @Param("id") workspaceId: string,
    @Param("campaignId", ParseUUIDPipe) campaignId: string,
  ): Promise<CampaignDetailData> {
    return this.campaignsService.duplicateCampaign(workspaceId, campaignId);
  }

  @Post(":campaignId/test-send")
  @WorkspaceRoles("admin", "owner")
  testSend(
    @Param("id") workspaceId: string,
    @Param("campaignId", ParseUUIDPipe) campaignId: string,
    @Body() { contactId }: CampaignTestSendDto,
    @CurrentUser() user: UserProfileData,
  ): Promise<TestSendResultData> {
    return this.campaignsService.testSend(
      workspaceId,
      campaignId,
      user,
      contactId,
    );
  }
}
