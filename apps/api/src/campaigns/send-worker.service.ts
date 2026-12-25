import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from "@nestjs/common";
import { DelayedError, Worker, type Job } from "bullmq";
import {
  SEND_CAMPAIGN_JOB,
  SEND_RECIPIENT_JOB,
  sendCampaignPayloadSchema,
  sendRecipientPayloadSchema,
} from "@repo/queue";
import { CampaignSenderService } from "src/campaigns/campaign-sender.service";
import { getRedisUrl, logOnce } from "src/campaigns/send-queue.service";

const SWEEP_INTERVAL_MS = 15_000;
const SHUTDOWN_TIMEOUT_MS = 20_000;
const RECIPIENT_CONCURRENCY = 5;
// ponytail: one limit and one queue for all workspaces, below Resend's 10 a second per team. Go per provider when campaigns wait on each other.
const RECIPIENT_LIMITER = { max: 5, duration: 1000 };

@Injectable()
export class SendWorkerService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(SendWorkerService.name);
  private workers: Worker[] = [];
  private sweepTimer?: NodeJS.Timeout;
  private sweeping?: Promise<void>;

  constructor(private readonly sender: CampaignSenderService) {}

  onApplicationBootstrap(): void {
    const connection = { url: getRedisUrl(), maxRetriesPerRequest: null };
    this.workers = [
      new Worker(
        SEND_CAMPAIGN_JOB,
        async (job) => {
          const { campaignId } = sendCampaignPayloadSchema.parse(job.data);
          await this.sender.startCampaign(campaignId);
        },
        { connection },
      ),
      new Worker(
        SEND_RECIPIENT_JOB,
        (job, token) => this.processRecipient(job, token),
        {
          connection,
          concurrency: RECIPIENT_CONCURRENCY,
          limiter: RECIPIENT_LIMITER,
        },
      ),
    ];

    const onError = logOnce(this.logger);
    for (const worker of this.workers) {
      worker.on("error", onError);
      worker.on("failed", (job, error) =>
        this.logger.error(`${worker.name} ${job?.id} failed`, error.stack),
      );
    }

    this.sweepTimer = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS);
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.sweepTimer);
    let timer: NodeJS.Timeout | undefined;
    // Closing waits for emails being sent, but never ends if Redis went away.
    await Promise.race([
      Promise.all([
        this.sweeping,
        ...this.workers.map((worker) => worker.close()),
      ]),
      new Promise((resolve) => {
        timer = setTimeout(resolve, SHUTDOWN_TIMEOUT_MS);
      }),
    ]);
    clearTimeout(timer);
  }

  private async processRecipient(job: Job, token?: string): Promise<void> {
    const { recipientSendId } = sendRecipientPayloadSchema.parse(job.data);
    const retry = await this.sender.sendRecipient(
      recipientSendId,
      job.attemptsStarted,
    );
    if (retry) {
      await job.moveToDelayed(Date.now() + retry.retryInMs, token);
      throw new DelayedError();
    }
  }

  private sweep(): void {
    this.sweeping ??= this.sender
      .sweep()
      .catch((error: unknown) =>
        this.logger.error(
          "Campaign sweep failed",
          error instanceof Error ? error.stack : error,
        ),
      )
      .finally(() => {
        this.sweeping = undefined;
      });
  }
}
