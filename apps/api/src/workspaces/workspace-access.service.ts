import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { and, eq, getTableColumns } from "drizzle-orm";
import {
  type Database,
  type WorkspaceMembersSelect,
  type WorkspacesSelect,
  organizationMembers,
  workspaceMembers,
  workspaceSlugRedirects,
  workspaces,
} from "@repo/db";
import { type AuthenticatedWorkspaceContext } from "@repo/shared";
import { DATABASE_TOKEN } from "src/database/database.constants";

/** Join on this wherever workspace members are read: without the organization there is no access. */
export const sameOrganizationMember = and(
  eq(organizationMembers.organizationId, workspaces.organizationId),
  eq(organizationMembers.userId, workspaceMembers.userId),
);

@Injectable()
export class WorkspaceAccessService {
  constructor(@Inject(DATABASE_TOKEN) private readonly db: Database) {}

  async resolve(
    workspaceId: string,
    userId: string,
  ): Promise<AuthenticatedWorkspaceContext> {
    const workspace = await this.getWorkspace(workspaceId);
    const membership = await this.getMembership(workspaceId, userId);

    if (!membership) {
      throw new ForbiddenException("You are not a member of this workspace");
    }

    return this.toAuthenticatedContext(workspace, membership);
  }

  async resolveBySlug(
    slug: string,
    userId: string,
  ): Promise<AuthenticatedWorkspaceContext> {
    const workspace = await this.findWorkspaceBySlugOrRedirect(slug);

    if (!workspace) {
      throw new NotFoundException("Workspace not found");
    }

    return this.resolve(workspace.id, userId);
  }

  async getWorkspace(workspaceId: string): Promise<WorkspacesSelect> {
    const [workspace] = await this.db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId));

    if (!workspace) {
      throw new NotFoundException("Workspace not found");
    }

    return workspace;
  }

  async getMembership(
    workspaceId: string,
    userId: string,
  ): Promise<WorkspaceMembersSelect | undefined> {
    const [membership] = await this.db
      .select(getTableColumns(workspaceMembers))
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
      .innerJoin(organizationMembers, sameOrganizationMember)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, userId),
        ),
      );

    return membership;
  }

  private async findWorkspaceBySlugOrRedirect(
    slug: string,
  ): Promise<WorkspacesSelect | undefined> {
    const [workspace] = await this.db
      .select()
      .from(workspaces)
      .where(eq(workspaces.slug, slug));

    if (workspace) {
      return workspace;
    }

    const [redirect] = await this.db
      .select({ workspaceId: workspaceSlugRedirects.workspaceId })
      .from(workspaceSlugRedirects)
      .where(eq(workspaceSlugRedirects.slug, slug));

    if (!redirect) {
      return undefined;
    }

    const [redirectedWorkspace] = await this.db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, redirect.workspaceId));

    return redirectedWorkspace;
  }

  private toAuthenticatedContext(
    workspace: WorkspacesSelect,
    membership: WorkspaceMembersSelect,
  ): AuthenticatedWorkspaceContext {
    return {
      workspace: {
        id: workspace.id,
        organizationId: workspace.organizationId,
        name: workspace.name,
        slug: workspace.slug,
        physicalAddress: workspace.physicalAddress,
        brandKit: workspace.brandKit ?? null,
        createdAt: workspace.createdAt,
        updatedAt: workspace.updatedAt,
      },
      role: membership.role,
    };
  }
}
