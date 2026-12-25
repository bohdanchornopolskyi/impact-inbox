import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import {
  prepareMarketingEmail,
  type PreparedMarketingEmail,
} from "@repo/email-renderer";
import { formatPhysicalAddress } from "@repo/shared";
import {
  CampaignReadinessService,
  isClientError,
} from "src/campaigns/campaign-readiness.service";
import {
  CampaignSendStore,
  type QueuedRecipient,
} from "src/campaigns/campaign-send.store";
import { SendQueueService } from "src/campaigns/send-queue.service";
import { getApiOrigin } from "src/common/api-origin";
import { SendProviderError } from "src/send-providers/send-provider";
import { SendProvidersService } from "src/send-providers/send-providers.service";
import { createTrackingLinks } from "src/tracking/tracking-links";

const INTERRUPTED_AFTER_MS = 10 * 60 * 1000;
const STALLED_AFTER_MS = 5 * 60 * 1000;
const PREPARED_CACHE_SIZE = 20;
const MAX_ATTEMPTS = 10;
const FIRST_RETRY_MS = 5000;
const MAX_RETRY_MS = 5 * 60 * 1000;

const PROVIDER_DELETED = "The send provider was deleted.";
const LIST_DELETED = "The contact list was deleted.";
const INTERRUPTED =
  "Sending was interrupted, so we can't tell if this email went out.";

type PreparedCampaign = { email: PreparedMarketingEmail; subject: string };

/** A problem that affects every recipient, so the rest of the campaign can't be sent. */
class CampaignFailure extends Error {}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function getWebOrigin(): string {
  return process.env.WEB_ORIGIN ?? "http://localhost:3000";
}

@Injectable()
export class CampaignSenderService {
  private readonly logger = new Logger(CampaignSenderService.name);
  private readonly prepared = new Map<string, Promise<PreparedCampaign>>();

  constructor(
    private readonly store: CampaignSendStore,
    private readonly queue: SendQueueService,
    private readonly readiness: CampaignReadinessService,
    private readonly sendProvidersService: SendProvidersService,
  ) {}

  /** Safe to repeat: it carries on from wherever an earlier run stopped. */
  async startCampaign(campaignId: string): Promise<void> {
    const campaign = await this.store.touchSending(campaignId);
    if (!campaign) {
      return;
    }

    if (!campaign.templateRevisionId && !campaign.failureReason) {
      try {
        // Sending and scheduling both store the provider, so null means it's gone.
        if (!campaign.sendProviderId) {
          throw new BadRequestException(PROVIDER_DELETED);
        }
        await this.readiness.assertReady(campaign);
      } catch (error) {
        if (!isClientError(error)) {
          throw error;
        }
        await this.failCampaign(campaignId, error.message);
        return;
      }
      await this.store.pinAudience(campaignId);
    }

    for await (const ids of this.store.queuedRecipientIds(campaignId)) {
      await this.queue.addRecipients(ids);
    }
    await this.store.finalise(campaignId);
  }

  /** Returns a delay when the provider refused the email and it should be tried again. */
  async sendRecipient(
    recipientSendId: string,
    attempt: number,
  ): Promise<{ retryInMs: number } | undefined> {
    const queued = await this.store.findQueuedRecipient(recipientSendId);
    if (!queued) {
      return undefined;
    }
    const { campaign, recipient } = queued;

    let email: Awaited<ReturnType<typeof this.buildEmail>>;
    try {
      email = await this.buildEmail(queued);
    } catch (error) {
      if (!(error instanceof CampaignFailure)) {
        throw error;
      }
      await this.failCampaign(campaign.id, errorMessage(error));
      return undefined;
    }
    if (!email) {
      await this.store.dropQueued(recipient.id);
      await this.store.finalise(campaign.id);
      return undefined;
    }

    if (!(await this.store.claimRecipient(recipient.id))) {
      return undefined;
    }

    let providerMessageId: string;
    try {
      ({ providerMessageId } = await email.provider.deliver(email.message));
    } catch (error) {
      const refusal = error instanceof SendProviderError ? error : undefined;
      if (refusal?.rateLimited && attempt < MAX_ATTEMPTS) {
        await this.store.releaseRecipient(recipient.id);
        return {
          retryInMs: Math.min(
            FIRST_RETRY_MS * 2 ** (attempt - 1),
            MAX_RETRY_MS,
          ),
        };
      }
      if (!refusal) {
        this.logger.error(`Recipient ${recipient.id} failed`, error);
      }
      await this.store.markFailed(
        recipient.id,
        refusal?.message ?? "The email could not be sent.",
      );
      await this.store.finalise(campaign.id);
      return undefined;
    }

    await this.store.markSent(recipient.id, providerMessageId);
    await this.store.finalise(campaign.id);
    return undefined;
  }

  /** Starts due campaigns and picks up whatever a restart or a Redis outage left behind. */
  async sweep(now = new Date()): Promise<void> {
    const interrupted = await this.store.failInterrupted(
      new Date(now.getTime() - INTERRUPTED_AFTER_MS),
      INTERRUPTED,
    );
    for (const campaignId of interrupted) {
      await this.store.finalise(campaignId);
    }

    // Without a queue, due campaigns stay scheduled and can still be cancelled.
    if (!(await this.queue.isAvailable())) {
      return;
    }
    const due = await this.store.claimDue(now);
    const stalled = await this.store.findStalled(
      new Date(now.getTime() - STALLED_AFTER_MS),
    );
    for (const campaignId of [...due, ...stalled]) {
      await this.queue.addCampaign(campaignId);
    }
  }

  private async failCampaign(
    campaignId: string,
    reason: string,
  ): Promise<void> {
    await this.store.failQueued(campaignId, reason);
    await this.store.finalise(campaignId);
  }

  /** Returns `null` when the contact may no longer be emailed. */
  private async buildEmail(queued: QueuedRecipient) {
    const { campaign, contact, recipient } = queued;
    if (!campaign.listId) {
      throw new CampaignFailure(LIST_DELETED);
    }
    if (!campaign.sendProviderId) {
      throw new CampaignFailure(PROVIDER_DELETED);
    }
    if (!contact) {
      return null;
    }

    const sender = await this.sendProvidersService
      .getForSending(campaign.workspaceId, campaign.sendProviderId)
      .catch((error: unknown) => {
        throw isClientError(error) ? new CampaignFailure(error.message) : error;
      });
    const { email, subject } = await this.prepare(queued);

    const token = recipient.unsubscribeToken;
    // Outside the try: without APP_SECRET the recipient stays queued.
    const trackingLinks = createTrackingLinks(recipient.id);
    let rendered: ReturnType<PreparedMarketingEmail["forRecipient"]>;
    try {
      rendered = email.forRecipient({
        subject,
        values: {
          ...contact.attributes,
          firstName: contact.firstName,
          lastName: contact.lastName,
          email: recipient.email,
          listName: queued.listName,
          workspaceName: queued.workspaceName,
          currentYear: String(new Date().getFullYear()),
          unsubscribeUrl: `${getWebOrigin()}/u/${token}`,
        },
        ...trackingLinks,
      });
    } catch (error) {
      throw new CampaignFailure(errorMessage(error));
    }

    return {
      provider: sender.provider,
      message: {
        ...rendered,
        from: {
          name: campaign.fromName ?? sender.from.name,
          email: campaign.fromEmail ?? sender.from.email,
        },
        replyTo: campaign.replyTo ?? sender.replyTo,
        to: recipient.email,
        headers: {
          "List-Unsubscribe": `<${getApiOrigin()}/api/unsubscribe/one-click/${token}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        idempotencyKey: recipient.id,
      },
    };
  }

  /** Renders the pinned revision once per campaign in this process. */
  private prepare(queued: QueuedRecipient): Promise<PreparedCampaign> {
    const { id } = queued.campaign;
    const cached = this.prepared.get(id);
    if (cached) {
      return cached;
    }

    const prepared = this.prepareCampaign(queued);
    this.prepared.set(id, prepared);
    prepared.catch(() => this.prepared.delete(id));
    if (this.prepared.size > PREPARED_CACHE_SIZE) {
      this.prepared.delete(this.prepared.keys().next().value!);
    }
    return prepared;
  }

  private async prepareCampaign({
    campaign,
    workspaceAddress,
  }: QueuedRecipient): Promise<PreparedCampaign> {
    const content = await this.store.findRevisionContent(
      campaign.templateRevisionId!,
    );
    const subject = campaign.subject ?? content.settings.subject ?? "";
    if (!subject.trim()) {
      throw new CampaignFailure("The campaign has no subject line.");
    }
    try {
      const email = await prepareMarketingEmail(content, {
        physicalAddress: formatPhysicalAddress(
          campaign.physicalAddress ?? workspaceAddress,
        ),
      });
      return { email, subject };
    } catch (error) {
      throw new CampaignFailure(errorMessage(error));
    }
  }
}
