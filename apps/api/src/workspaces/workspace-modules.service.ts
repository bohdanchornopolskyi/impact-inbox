import {
  BadRequestException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from "@nestjs/common";
import { and, eq } from "drizzle-orm";
import { type Database, workspaceModules } from "@repo/db";
import {
  isEmptyModuleSection,
  type CreateWorkspaceModuleInput,
  type UpdateWorkspaceModuleInput,
  type WorkspaceModuleData,
} from "@repo/shared";
import { DATABASE_TOKEN } from "src/database/database.constants";
import { WorkspaceAccessService } from "src/workspaces/workspace-access.service";

@Injectable()
export class WorkspaceModulesService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
    private readonly workspaceAccessService: WorkspaceAccessService,
  ) {}

  async listModules(workspaceId: string): Promise<WorkspaceModuleData[]> {
    await this.workspaceAccessService.getWorkspace(workspaceId);

    return this.db
      .select()
      .from(workspaceModules)
      .where(eq(workspaceModules.workspaceId, workspaceId));
  }

  async createModule(
    workspaceId: string,
    dto: CreateWorkspaceModuleInput,
  ): Promise<WorkspaceModuleData> {
    await this.workspaceAccessService.getWorkspace(workspaceId);
    this.assertModuleContent(dto.content);
    const [created] = await this.db
      .insert(workspaceModules)
      .values({
        workspaceId,
        name: dto.name,
        content: dto.content,
      })
      .returning();

    if (!created) {
      throw new InternalServerErrorException("Module creation failed.");
    }

    return created;
  }

  async updateModule(
    workspaceId: string,
    moduleId: string,
    dto: UpdateWorkspaceModuleInput,
  ): Promise<WorkspaceModuleData> {
    if (dto.content !== undefined) {
      this.assertModuleContent(dto.content);
    }

    const [updated] = await this.db
      .update(workspaceModules)
      .set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.content !== undefined ? { content: dto.content } : {}),
      })
      .where(
        and(
          eq(workspaceModules.id, moduleId),
          eq(workspaceModules.workspaceId, workspaceId),
        ),
      )
      .returning();

    if (!updated) {
      throw new NotFoundException("Module not found");
    }

    return updated;
  }

  async deleteModule(workspaceId: string, moduleId: string): Promise<void> {
    const [deleted] = await this.db
      .delete(workspaceModules)
      .where(
        and(
          eq(workspaceModules.id, moduleId),
          eq(workspaceModules.workspaceId, workspaceId),
        ),
      )
      .returning({ id: workspaceModules.id });

    if (!deleted) {
      throw new NotFoundException("Module not found");
    }
  }

  private assertModuleContent(
    content: CreateWorkspaceModuleInput["content"],
  ): void {
    if (isEmptyModuleSection(content)) {
      throw new BadRequestException(
        "Module content must include at least one block.",
      );
    }
  }
}
