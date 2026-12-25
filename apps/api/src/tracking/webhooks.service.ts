import { Inject, Injectable, Logger } from "@nestjs/common";
import { setTimeout as sleep } from "node:timers/promises";
import { and, eq, inArray } from "drizzle-orm";
import {
  campaigns,
  recipientSends,
  sendProviders,
  type Database,
} from "@repo/db";
import { type SendProviderType } from "@repo/shared";
import { deriveKey } from "src/common/app-secret";
import { DATABASE_TOKEN } from "src/database/database.constants";
import {
  readCredentials,
  type ProviderCredentials,
} from "src/send-providers/credentials";
import {
  EmailEventsService,
  type NewEmailEvent,
} from "src/tracking/email-events.service";
import { type ProviderEvent } from "src/tracking/provider-events";
import { readClickLink } from "src/tracking/tracking-links";

const SECOND_LOOK_MS = 2000;

type Verify = (credentials: ProviderCredentials) => boolean;

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
    private readonly emailEventsService: EmailEventsService,
  ) {}

  /** Never says whether an id was unknown or the signature was wrong. */
  async receive(
    type: SendProviderType,
    events: ProviderEvent[],
    verify: Verify,
  ): Promise<void> {
    // Checked before the lookup, or a 503 would show that an id exists.
    deriveKey("send-provider-credentials");
    if (events.length === 0) {
      return;
    }

    const { skipped } = await this.save(type, events, verify);
    if (skipped.length === 0) {
      return;
    }
    // The provider can call before the worker has stored the message id.
    await sleep(SECOND_LOOK_MS);
    const { refusedBy } = await this.save(type, skipped, verify);
    for (const providerId of refusedBy) {
      this.logger.warn(
        `Refused a ${type} webhook: the signature doesn't match the secret of send provider ${providerId}`,
      );
    }
  }

  private async save(
    type: SendProviderType,
    events: ProviderEvent[],
    verify: Verify,
  ): Promise<{ skipped: ProviderEvent[]; refusedBy: string[] }> {
    const rows = await this.db
      .select({
        id: recipientSends.id,
        email: recipientSends.email,
        messageId: recipientSends.providerMessageId,
        workspaceId: campaigns.workspaceId,
        provider: sendProviders,
      })
      .from(recipientSends)
      .innerJoin(campaigns, eq(campaigns.id, recipientSends.campaignId))
      .innerJoin(sendProviders, eq(sendProviders.id, campaigns.sendProviderId))
      .where(
        and(
          eq(sendProviders.type, type),
          inArray(recipientSends.providerMessageId, [
            ...new Set(events.map(({ messageId }) => messageId)),
          ]),
        ),
      );

    const verified = new Map<string, boolean>();
    for (const { provider } of rows) {
      if (!verified.has(provider.id)) {
        const credentials = readCredentials(provider);
        verified.set(provider.id, credentials !== null && verify(credentials));
      }
    }
    const recipients = new Map(
      rows
        .filter(({ provider }) => verified.get(provider.id))
        .map((row) => [row.messageId, row]),
    );

    const skipped: ProviderEvent[] = [];
    const engagement: NewEmailEvent[] = [];
    for (const { messageId, link, ...event } of events) {
      const recipient = recipients.get(messageId);
      if (!recipient) {
        skipped.push({ messageId, link, ...event });
        continue;
      }
      const row = {
        ...event,
        recipientSendId: recipient.id,
        source: "provider" as const,
      };
      if (event.type === "bounced" || event.type === "complained") {
        await this.emailEventsService.recordFailure(recipient, row);
      } else if (event.type === "clicked") {
        // Every link we track is ours, so anything else is the unsubscribe link.
        const url = readClickLink(recipient.id, link ?? "");
        if (url) {
          engagement.push({ ...row, url });
        }
      } else {
        engagement.push(row);
      }
    }
    await this.emailEventsService.record(engagement);

    return {
      skipped,
      refusedBy: [...verified].filter(([, ok]) => !ok).map(([id]) => id),
    };
  }
}
