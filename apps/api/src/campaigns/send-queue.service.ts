import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Queue } from "bullmq";
import {
  SEND_CAMPAIGN_JOB,
  SEND_RECIPIENT_JOB,
  type SendCampaignPayload,
  type SendRecipientPayload,
} from "@repo/queue";
import {
  getRedisUrl,
  jobOptions,
  logOnce,
  withTimeout,
} from "src/common/redis-queue";

export function sendingUnavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException(
    "Sending isn't available right now. Try again in a few minutes.",
  );
}

@Injectable()
export class SendQueueService implements OnApplicationShutdown {
  private readonly logger = new Logger(SendQueueService.name);
  private readonly campaigns: Queue<SendCampaignPayload>;
  private readonly recipients: Queue<SendRecipientPayload>;

  constructor() {
    const connection = { url: getRedisUrl(), enableOfflineQueue: false };
    this.campaigns = new Queue(SEND_CAMPAIGN_JOB, { connection });
    this.recipients = new Queue(SEND_RECIPIENT_JOB, { connection });
    const onError = logOnce(this.logger);
    this.campaigns.on("error", onError);
    this.recipients.on("error", onError);
  }

  async isAvailable(): Promise<boolean> {
    try {
      await withTimeout(this.campaigns.getJobCounts("active"));
      return true;
    } catch {
      return false;
    }
  }

  async assertAvailable(): Promise<void> {
    if (!(await this.isAvailable())) {
      throw sendingUnavailable();
    }
  }

  async addCampaign(campaignId: string): Promise<void> {
    await withTimeout(
      this.campaigns.add(
        SEND_CAMPAIGN_JOB,
        { campaignId },
        jobOptions(campaignId),
      ),
    );
  }

  async addRecipients(recipientSendIds: string[]): Promise<void> {
    await this.recipients.addBulk(
      recipientSendIds.map((recipientSendId) => ({
        name: SEND_RECIPIENT_JOB,
        data: { recipientSendId },
        opts: jobOptions(recipientSendId),
      })),
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await withTimeout(
      Promise.all([this.campaigns.close(), this.recipients.close()]),
    ).catch(() => undefined);
  }
}
