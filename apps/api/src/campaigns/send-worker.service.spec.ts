import { Logger, ServiceUnavailableException } from "@nestjs/common";
import { createServer, type AddressInfo, type Server, type Socket } from "net";
import { type CampaignSenderService } from "./campaign-sender.service";
import { SendQueueService } from "./send-queue.service";
import { SendWorkerService } from "./send-worker.service";

describe("without a working Redis", () => {
  const originalUrl = process.env.REDIS_URL;
  const sockets: Socket[] = [];
  let server: Server;
  let silentPort: number;

  beforeAll(async () => {
    jest.spyOn(Logger.prototype, "error").mockImplementation();
    server = createServer((socket) => void sockets.push(socket));
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    silentPort = (server.address() as AddressInfo).port;
  });

  afterAll(() => {
    process.env.REDIS_URL = originalUrl;
    if (originalUrl === undefined) {
      delete process.env.REDIS_URL;
    }
    sockets.forEach((socket) => socket.destroy());
    server.close();
  });

  it.each(["refuses connections", "never answers"])(
    "starts, returns 503 and shuts down when it %s",
    async (problem) => {
      const port = problem === "never answers" ? silentPort : 1;
      process.env.REDIS_URL = `redis://127.0.0.1:${port}`;
      const queue = new SendQueueService();
      const worker = new SendWorkerService({} as CampaignSenderService);
      worker.onApplicationBootstrap();

      await expect(queue.assertAvailable()).rejects.toThrow(
        ServiceUnavailableException,
      );

      await worker.onModuleDestroy();
      await queue.onApplicationShutdown();
    },
    15_000,
  );
});
