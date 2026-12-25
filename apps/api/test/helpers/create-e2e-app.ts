import { INestApplication } from "@nestjs/common";
import {
  Test,
  type TestingModule,
  type TestingModuleBuilder,
} from "@nestjs/testing";
import { App } from "supertest/types";
import { AppModule } from "../../src/app.module";
import { SendQueueService } from "../../src/campaigns/send-queue.service";
import { SendWorkerService } from "../../src/campaigns/send-worker.service";
import { ContactImportQueueService } from "../../src/contacts/contact-import-queue.service";
import { ContactImportWorkerService } from "../../src/contacts/contact-import-worker.service";
import { configureApp } from "../../src/configure-app";

/** For specs that never send, so they don't need Redis. */
export const withoutSendQueue = (builder: TestingModuleBuilder) =>
  builder
    .overrideProvider(SendQueueService)
    .useValue({})
    .overrideProvider(SendWorkerService)
    .useValue({})
    .overrideProvider(ContactImportQueueService)
    .useValue({ add: () => Promise.resolve() })
    .overrideProvider(ContactImportWorkerService)
    .useValue({});

export async function createE2eApp(
  customise: (builder: TestingModuleBuilder) => TestingModuleBuilder = (
    builder,
  ) => builder,
): Promise<INestApplication<App>> {
  const moduleFixture: TestingModule = await customise(
    Test.createTestingModule({ imports: [AppModule] }),
  ).compile();

  const app = moduleFixture.createNestApplication();
  configureApp(app);
  // Otherwise supertest opens a new port per request, and another local program on that port can answer instead.
  await app.listen(0, "127.0.0.1");
  return app;
}
