import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import {
  campaigns,
  sendProviders,
  workspaces,
  type Database,
  type SendProvidersSelect,
  type Transaction,
} from "@repo/db";
import type {
  CreateSendProviderInput,
  SendProviderData,
  UpdateSendProviderInput,
} from "@repo/shared";
import { DATABASE_TOKEN } from "src/database/database.constants";
import { createSendProvider } from "src/send-providers/create-send-provider";
import {
  encryptCredentials,
  mergeCredentials,
  readCredentials,
} from "src/send-providers/credentials";
import type {
  DeliverInput,
  SendProvider,
} from "src/send-providers/send-provider";
import { toSendProviderData } from "src/send-providers/send-provider.mapper";

export type ProviderForSending = {
  sendProviderId: string;
  provider: SendProvider;
  from: DeliverInput["from"];
  replyTo: string | null;
};

@Injectable()
export class SendProvidersService {
  constructor(@Inject(DATABASE_TOKEN) private readonly db: Database) {}

  async list(workspaceId: string): Promise<SendProviderData[]> {
    const rows = await this.db
      .select()
      .from(sendProviders)
      .where(eq(sendProviders.workspaceId, workspaceId))
      .orderBy(asc(sendProviders.createdAt), asc(sendProviders.id));

    return rows.map(toSendProviderData);
  }

  async create(
    workspaceId: string,
    { credentials, isDefault, type, ...fields }: CreateSendProviderInput,
  ): Promise<SendProviderData> {
    const id = randomUUID();
    const encryptedCredentials = encryptCredentials(id, credentials);

    const created = await this.db.transaction(async (tx) => {
      await this.lockWorkspace(tx, workspaceId);
      const [existing] = await tx
        .select({ id: sendProviders.id })
        .from(sendProviders)
        .where(eq(sendProviders.workspaceId, workspaceId))
        .limit(1);

      if (existing && isDefault) {
        await this.clearDefault(tx, workspaceId);
      }

      const [row] = await tx
        .insert(sendProviders)
        .values({
          ...fields,
          id,
          workspaceId,
          type,
          encryptedCredentials,
          isDefault: !existing || isDefault === true,
        })
        .returning();
      return row!;
    });

    return toSendProviderData(created);
  }

  async update(
    workspaceId: string,
    providerId: string,
    input: UpdateSendProviderInput,
  ): Promise<SendProviderData> {
    const updated = await this.db.transaction(async (tx) => {
      await this.lockWorkspace(tx, workspaceId);
      const provider = await this.find(tx, workspaceId, providerId);

      if (input.type !== provider.type) {
        throw new BadRequestException(
          "The provider type can't be changed. Add a new provider instead.",
        );
      }

      const encryptedCredentials =
        input.credentials &&
        encryptCredentials(
          provider.id,
          mergeCredentials(readCredentials(provider), input).credentials,
        );

      if (input.isDefault && !provider.isDefault) {
        await this.clearDefault(tx, workspaceId);
      }

      const [row] = await tx
        .update(sendProviders)
        .set({
          name: input.name,
          fromName: input.fromName,
          fromEmail: input.fromEmail,
          replyTo: input.replyTo,
          isDefault: input.isDefault,
          encryptedCredentials,
        })
        .where(eq(sendProviders.id, provider.id))
        .returning();
      return row!;
    });

    return toSendProviderData(updated);
  }

  /**
   * Scheduled campaigns move to the default provider. Deleting the default
   * makes the oldest remaining provider the default.
   */
  async delete(workspaceId: string, providerId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.lockWorkspace(tx, workspaceId);
      const provider = await this.find(tx, workspaceId, providerId);
      const [next] = await tx
        .select({ id: sendProviders.id })
        .from(sendProviders)
        .where(
          and(
            eq(sendProviders.workspaceId, workspaceId),
            ne(sendProviders.id, provider.id),
          ),
        )
        .orderBy(
          desc(sendProviders.isDefault),
          asc(sendProviders.createdAt),
          asc(sendProviders.id),
        )
        .limit(1);

      // Before the delete, because the foreign key clears the campaign's provider.
      if (next) {
        await tx
          .update(campaigns)
          .set({ sendProviderId: next.id })
          .where(
            and(
              eq(campaigns.sendProviderId, provider.id),
              eq(campaigns.status, "scheduled"),
            ),
          );
      }
      await tx.delete(sendProviders).where(eq(sendProviders.id, provider.id));

      if (next && provider.isDefault) {
        await tx
          .update(sendProviders)
          .set({ isDefault: true })
          .where(eq(sendProviders.id, next.id));
      }
    });
  }

  async assertExists(workspaceId: string, providerId: string): Promise<void> {
    await this.find(this.db, workspaceId, providerId);
  }

  /** Pass null to use the workspace default. */
  async getForSending(
    workspaceId: string,
    sendProviderId: string | null,
  ): Promise<ProviderForSending> {
    const provider = sendProviderId
      ? await this.find(this.db, workspaceId, sendProviderId)
      : await this.findDefault(workspaceId);
    const credentials = readCredentials(provider);

    if (!credentials) {
      throw new BadRequestException(
        `The saved credentials for ${provider.name} can't be read. Enter them again in workspace settings.`,
      );
    }

    return {
      sendProviderId: provider.id,
      provider: createSendProvider(credentials),
      from: { name: provider.fromName, email: provider.fromEmail },
      replyTo: provider.replyTo,
    };
  }

  private async findDefault(workspaceId: string): Promise<SendProvidersSelect> {
    const [provider] = await this.db
      .select()
      .from(sendProviders)
      .where(
        and(
          eq(sendProviders.workspaceId, workspaceId),
          eq(sendProviders.isDefault, true),
        ),
      );

    if (!provider) {
      throw new BadRequestException(
        "Add a send provider in workspace settings first.",
      );
    }

    return provider;
  }

  private async find(
    db: Pick<Database, "select">,
    workspaceId: string,
    providerId: string,
  ): Promise<SendProvidersSelect> {
    const [provider] = await db
      .select()
      .from(sendProviders)
      .where(
        and(
          eq(sendProviders.id, providerId),
          eq(sendProviders.workspaceId, workspaceId),
        ),
      );

    if (!provider) {
      throw new NotFoundException("Send provider not found");
    }

    return provider;
  }

  /** Serializes writes, so two requests can't both pick or replace the default. */
  private async lockWorkspace(
    tx: Transaction,
    workspaceId: string,
  ): Promise<void> {
    await tx
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .for("no key update");
  }

  private async clearDefault(
    tx: Transaction,
    workspaceId: string,
  ): Promise<void> {
    await tx
      .update(sendProviders)
      .set({ isDefault: false })
      .where(
        and(
          eq(sendProviders.workspaceId, workspaceId),
          eq(sendProviders.isDefault, true),
        ),
      );
  }
}
