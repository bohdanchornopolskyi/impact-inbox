import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from "@nestjs/common";
import { Worker } from "bullmq";
import { IMPORT_CONTACTS_JOB, importContactsPayloadSchema } from "@repo/queue";
import { getRedisUrl, logOnce } from "src/common/redis-queue";
import { ContactImportsService } from "src/contacts/contact-imports.service";

const SWEEP_INTERVAL_MS = 60_000;

@Injectable()
export class ContactImportWorkerService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ContactImportWorkerService.name);
  private worker?: Worker;
  private sweepTimer?: NodeJS.Timeout;

  constructor(private readonly contactImportsService: ContactImportsService) {}

  onApplicationBootstrap(): void {
    this.worker = new Worker(
      IMPORT_CONTACTS_JOB,
      async ({ data }) => {
        const { importId } = importContactsPayloadSchema.parse(data);
        await this.contactImportsService.processImport(importId);
      },
      { connection: { url: getRedisUrl(), maxRetriesPerRequest: null } },
    );
    this.worker.on("error", logOnce(this.logger));
    this.worker.on("failed", (job, error) =>
      this.logger.error(`Import job ${job?.id} failed`, error.stack),
    );

    void this.sweep();
    this.sweepTimer = setInterval(() => void this.sweep(), SWEEP_INTERVAL_MS);
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.sweepTimer);
    // Forced, because an import can take minutes and carries on after a restart.
    await this.worker?.close(true);
  }

  private async sweep(): Promise<void> {
    try {
      await this.contactImportsService.requeueInterrupted();
    } catch (error) {
      this.logger.error("Import sweep failed", error);
    }
  }
}
