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
import { ZodValidationPipe } from "nestjs-zod";
import {
  createSendProviderSchema,
  updateSendProviderSchema,
  type CreateSendProviderInput,
  type SendProviderData,
  type TestSendResultData,
  type UpdateSendProviderInput,
  type UserProfileData,
} from "@repo/shared";
import { CurrentUser } from "src/auth/decorators/current-user.decorator";
import { SendProvidersService } from "src/send-providers/send-providers.service";
import { TestSendService } from "src/send-providers/test-send.service";
import { WorkspaceRoles } from "src/workspaces/decorators/workspace-roles.decorator";
import { WorkspaceGuard } from "src/workspaces/guards/workspace.guard";

@Controller("workspaces/:id/send-providers")
@UseGuards(WorkspaceGuard)
export class SendProvidersController {
  constructor(
    private readonly sendProvidersService: SendProvidersService,
    private readonly testSendService: TestSendService,
  ) {}

  @Get()
  list(@Param("id") workspaceId: string): Promise<SendProviderData[]> {
    return this.sendProvidersService.list(workspaceId);
  }

  // These schemas are unions, so createZodDto can't make a class from them.
  @Post()
  @WorkspaceRoles("admin", "owner")
  create(
    @Param("id") workspaceId: string,
    @Body(new ZodValidationPipe(createSendProviderSchema))
    input: CreateSendProviderInput,
  ): Promise<SendProviderData> {
    return this.sendProvidersService.create(workspaceId, input);
  }

  @Patch(":providerId")
  @WorkspaceRoles("admin", "owner")
  update(
    @Param("id") workspaceId: string,
    @Param("providerId", ParseUUIDPipe) providerId: string,
    @Body(new ZodValidationPipe(updateSendProviderSchema))
    input: UpdateSendProviderInput,
  ): Promise<SendProviderData> {
    return this.sendProvidersService.update(workspaceId, providerId, input);
  }

  @Delete(":providerId")
  @WorkspaceRoles("admin", "owner")
  async delete(
    @Param("id") workspaceId: string,
    @Param("providerId", ParseUUIDPipe) providerId: string,
  ): Promise<{ success: true }> {
    await this.sendProvidersService.delete(workspaceId, providerId);
    return { success: true };
  }

  @Post(":providerId/test-send")
  @WorkspaceRoles("admin", "owner")
  testSend(
    @Param("id") workspaceId: string,
    @Param("providerId", ParseUUIDPipe) providerId: string,
    @CurrentUser() user: UserProfileData,
  ): Promise<TestSendResultData> {
    return this.testSendService.sendSample(workspaceId, providerId, user);
  }
}
