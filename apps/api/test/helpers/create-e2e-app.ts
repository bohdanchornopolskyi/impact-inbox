import { INestApplication } from "@nestjs/common";
import {
  Test,
  type TestingModule,
  type TestingModuleBuilder,
} from "@nestjs/testing";
import { App } from "supertest/types";
import { AppModule } from "../../src/app.module";
import { configureApp } from "../../src/configure-app";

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
