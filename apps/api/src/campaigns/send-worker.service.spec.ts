import { Logger, ServiceUnavailableException } from "@nestjs/common";
import { type CampaignSenderService } from "./campaign-sender.service";
import { SendQueueService } from "./send-queue.service";
import { SendWorkerService } from "./send-worker.service";

jest.mock("./campaign-sender.service", () => ({}));

describe("without Redis", () => {
  const originalUrl = process.env.REDIS_URL;

  afterAll(() => {
    if (originalUrl === undefined) {
      delete process.env.REDIS_URL;
    } else {
      process.env.REDIS_URL = originalUrl;
    }
  });

  it("starts, returns 503 and shuts down", async () => {
    jest.spyOn(Logger.prototype, "error").mockImplementation();
    process.env.REDIS_URL = "redis://127.0.0.1:1";
    const queue = new SendQueueService();
    const worker = new SendWorkerService({} as CampaignSenderService);
    worker.onApplicationBootstrap();

    await expect(queue.assertAvailable()).rejects.toThrow(
      ServiceUnavailableException,
    );

    await worker.onModuleDestroy();
    await queue.onApplicationShutdown();
  }, 15_000);
});
