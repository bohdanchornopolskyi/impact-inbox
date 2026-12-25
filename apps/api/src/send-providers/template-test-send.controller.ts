import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from "@nestjs/common";
import type { TestSendResultData, UserProfileData } from "@repo/shared";
import { CurrentUser } from "src/auth/decorators/current-user.decorator";
import { TemplateTestSendDto } from "src/send-providers/dto/template-test-send.dto";
import { TestSendService } from "src/send-providers/test-send.service";
import { TemplatesService } from "src/templates/templates.service";
import { WorkspaceRoles } from "src/workspaces/decorators/workspace-roles.decorator";
import { WorkspaceGuard } from "src/workspaces/guards/workspace.guard";

@Controller("workspaces/:id/templates/:templateId/test-send")
@UseGuards(WorkspaceGuard)
export class TemplateTestSendController {
  constructor(
    private readonly templatesService: TemplatesService,
    private readonly testSendService: TestSendService,
  ) {}

  @Post()
  @WorkspaceRoles("admin", "owner")
  async testSend(
    @Param("id") workspaceId: string,
    @Param("templateId", ParseUUIDPipe) templateId: string,
    @Body() { sendProviderId, contactId }: TemplateTestSendDto,
    @CurrentUser() user: UserProfileData,
  ): Promise<TestSendResultData> {
    const { content } = await this.templatesService.getTemplate(
      workspaceId,
      templateId,
    );

    return this.testSendService.sendTest({
      workspaceId,
      user,
      content,
      sendProviderId: sendProviderId ?? null,
      contactId,
    });
  }
}
