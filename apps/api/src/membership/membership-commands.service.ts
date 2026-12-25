import {
  Inject,
  Injectable,
  InternalServerErrorException,
} from "@nestjs/common";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  invites,
  organizationMembers,
  users,
  workspaceMembers,
  workspaces,
  type Database,
  type OrganizationMembersSelect,
  type Transaction,
  type WorkspaceMembersSelect,
} from "@repo/db";
import { type OrganizationRole, type WorkspaceRole } from "@repo/shared";
import { DATABASE_TOKEN } from "src/database/database.constants";

@Injectable()
export class MembershipCommandsService {
  constructor(@Inject(DATABASE_TOKEN) private readonly db: Database) {}

  async ensureOrgMember(
    organizationId: string,
    userId: string,
    role: OrganizationRole = "member",
    tx?: Transaction,
  ): Promise<OrganizationMembersSelect> {
    return (tx ?? this.db).transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(organizationMembers)
        .where(
          and(
            eq(organizationMembers.organizationId, organizationId),
            eq(organizationMembers.userId, userId),
          ),
        );

      if (existing) {
        return existing;
      }

      // Rows left from an earlier membership would come back to life.
      await this.removeWorkspaceMemberships(organizationId, userId, tx);

      const [membership] = await tx
        .insert(organizationMembers)
        .values({
          organizationId,
          userId,
          role,
        })
        .returning();

      if (!membership) {
        throw new InternalServerErrorException(
          "Organization membership creation failed.",
        );
      }

      return membership;
    });
  }

  /** Also ends the person's workspace access and pending invites in the organization. */
  async removeOrgMember(organizationId: string, userId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .delete(organizationMembers)
        .where(
          and(
            eq(organizationMembers.organizationId, organizationId),
            eq(organizationMembers.userId, userId),
          ),
        );

      await this.removeWorkspaceMemberships(organizationId, userId, tx);

      await tx
        .update(invites)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(invites.organizationId, organizationId),
            inArray(
              invites.email,
              tx
                .select({ email: sql`lower(${users.email})` })
                .from(users)
                .where(eq(users.id, userId)),
            ),
            isNull(invites.acceptedAt),
            isNull(invites.revokedAt),
          ),
        );
    });
  }

  async ensureWorkspaceMember(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
    tx?: Transaction,
  ): Promise<WorkspaceMembersSelect> {
    const db = tx ?? this.db;

    const [existing] = await db
      .select()
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, userId),
        ),
      );

    if (existing) {
      return existing;
    }

    const [membership] = await db
      .insert(workspaceMembers)
      .values({
        workspaceId,
        userId,
        role,
      })
      .returning();

    if (!membership) {
      throw new InternalServerErrorException(
        "Workspace membership creation failed.",
      );
    }

    return membership;
  }

  /** Workspaces the person owned go to the organization owner. */
  private async removeWorkspaceMemberships(
    organizationId: string,
    userId: string,
    tx: Transaction,
  ): Promise<void> {
    const removed = await tx
      .delete(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.userId, userId),
          inArray(
            workspaceMembers.workspaceId,
            tx
              .select({ id: workspaces.id })
              .from(workspaces)
              .where(eq(workspaces.organizationId, organizationId)),
          ),
        ),
      )
      .returning();
    const owned = removed.filter(({ role }) => role === "owner");

    const [owner] = await tx
      .select({ userId: organizationMembers.userId })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, organizationId),
          eq(organizationMembers.role, "owner"),
        ),
      );

    if (!owner || owned.length === 0) {
      return;
    }

    await tx
      .insert(workspaceMembers)
      .values(
        owned.map(({ workspaceId }) => ({
          workspaceId,
          userId: owner.userId,
          role: "owner" as const,
        })),
      )
      .onConflictDoUpdate({
        target: [workspaceMembers.workspaceId, workspaceMembers.userId],
        set: { role: "owner" },
      });
  }
}
