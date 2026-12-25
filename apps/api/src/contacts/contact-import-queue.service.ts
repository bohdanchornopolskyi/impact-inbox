import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Queue } from "bullmq";
import { IMPORT_CONTACTS_JOB, type ImportContactsPayload } from "@repo/queue";
import {
  getRedisUrl,
  jobOptions,
  logOnce,
  withTimeout,
} from "src/common/redis-queue";

@Injectable()
export class ContactImportQueueService implements OnApplicationShutdown {
  private readonly logger = new Logger(ContactImportQueueService.name);
  private readonly imports = new Queue<ImportContactsPayload>(
    IMPORT_CONTACTS_JOB,
    { connection: { url: getRedisUrl(), enableOfflineQueue: false } },
  );

  constructor() {
    this.imports.on("error", logOnce(this.logger));
  }

  async add(importId: string): Promise<void> {
    try {
      await withTimeout(
        this.imports.add(
          IMPORT_CONTACTS_JOB,
          { importId },
          jobOptions(importId),
        ),
      );
    } catch (error) {
      this.logger.error(`Import ${importId} was not queued`, error);
      throw new ServiceUnavailableException(
        "Large imports aren't available right now. Try again in a few minutes.",
      );
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await withTimeout(this.imports.close()).catch(() => undefined);
  }
}
