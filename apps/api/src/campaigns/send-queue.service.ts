import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Queue, type JobsOptions } from "bullmq";
import {
  SEND_CAMPAIGN_JOB,
  SEND_RECIPIENT_JOB,
  type SendCampaignPayload,
  type SendRecipientPayload,
} from "@repo/queue";

const REDIS_TIMEOUT_MS = 3000;

export function getRedisUrl(): string {
  return process.env.REDIS_URL ?? "redis://localhost:6379";
}

/** Redis repeats connection errors on every retry, so each message is logged once in a row. */
export function logOnce(logger: Logger): (error: Error) => void {
  let last: string | undefined;
  return (error) => {
    const message = error.message || String(error);
    if (message !== last) {
      last = message;
      logger.error(`Send queue: ${message}`);
    }
  };
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error("Redis did not respond")),
      REDIS_TIMEOUT_MS,
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// The id stops duplicates, and a finished job has to go so the sweep can add it again.
function jobOptions(id: string): JobsOptions {
  return { jobId: id, removeOnComplete: true, removeOnFail: true };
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
      throw new ServiceUnavailableException(
        "Sending isn't available right now. Try again in a few minutes.",
      );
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
