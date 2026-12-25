import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { and, eq, isNull } from "drizzle-orm";
import { invites, users, type Database, type InvitesSelect } from "@repo/db";
import {
  type InviteAcceptInput,
  type InviteAcceptResultData,
  type UserProfileData,
} from "@repo/shared";
import { DATABASE_TOKEN } from "src/database/database.constants";
import { InvitesService, normalizeEmail } from "src/invites/invites.service";
import { MembershipCommandsService } from "src/membership/membership-commands.service";
import { RegistrationService } from "src/onboarding/registration.service";

@Injectable()
export class InviteAcceptService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
    private readonly invitesService: InvitesService,
    private readonly membershipCommands: MembershipCommandsService,
    private readonly registrationService: RegistrationService,
  ) {}

  async acceptInvite(
    input: InviteAcceptInput,
    currentUser?: UserProfileData,
  ): Promise<InviteAcceptResultData> {
    const wantsSignUp =
      input.name !== undefined ||
      input.password !== undefined ||
      input.confirmPassword !== undefined;

    if (!wantsSignUp) {
      return this.acceptForSession(input.token, currentUser);
    }

    if (currentUser) {
      throw new BadRequestException(
        "Sign out before creating an account for this invite",
      );
    }

    return this.acceptWithSignUp(input);
  }

  private async acceptWithSignUp({
    token: inviteToken,
    name,
    password,
    confirmPassword,
  }: InviteAcceptInput): Promise<InviteAcceptResultData> {
    if (!name || !password || !confirmPassword) {
      throw new BadRequestException("Sign-up fields are required");
    }

    const invite = await this.requireAcceptableInvite(inviteToken);
    const { token } = await this.registrationService.signUp({
      email: invite.email,
      name,
      password,
      confirmPassword,
    });

    const [user] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, invite.email));

    if (!user) {
      throw new InternalServerErrorException("Invite accept failed.");
    }

    await this.applyMembership(invite, user.id);
    return { success: true, token };
  }

  private async acceptForSession(
    tokenValue: string,
    currentUser?: UserProfileData,
  ): Promise<InviteAcceptResultData> {
    const invite = await this.requireAcceptableInvite(tokenValue);

    if (!currentUser) {
      throw new UnauthorizedException(
        "Sign in or create an account to accept this invite",
      );
    }

    if (normalizeEmail(currentUser.email) !== invite.email) {
      throw new ForbiddenException(
        "This invite was sent to a different email address",
      );
    }

    await this.applyMembership(invite, currentUser.id);
    return { success: true };
  }

  private async requireAcceptableInvite(
    tokenValue: string,
  ): Promise<InvitesSelect> {
    const invite = await this.invitesService.findByToken(tokenValue);

    if (!invite) {
      throw new NotFoundException("Invalid invite link");
    }

    if (invite.revokedAt) {
      throw new BadRequestException("Invite has been revoked");
    }

    if (invite.acceptedAt) {
      throw new BadRequestException("Invite has already been accepted");
    }

    if (invite.expiresAt < new Date()) {
      throw new BadRequestException("Invite has expired");
    }

    return invite;
  }

  private async applyMembership(
    invite: InvitesSelect,
    userId: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(invites)
        .set({ acceptedAt: new Date() })
        .where(
          and(
            eq(invites.id, invite.id),
            isNull(invites.acceptedAt),
            isNull(invites.revokedAt),
          ),
        )
        .returning();

      if (!updated) {
        throw new ConflictException("Invite is no longer available");
      }

      await this.membershipCommands.ensureOrgMember(
        invite.organizationId,
        userId,
        invite.organizationRole,
        tx,
      );

      if (invite.workspaceId && invite.workspaceRole) {
        await this.membershipCommands.ensureWorkspaceMember(
          invite.workspaceId,
          userId,
          invite.workspaceRole,
          tx,
        );
      }
    });
  }
}
