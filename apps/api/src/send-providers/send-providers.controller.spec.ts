import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { ApiFailure } from "@repo/shared";
import request from "supertest";
import type { App } from "supertest/types";
import { configureApp } from "src/configure-app";
import { TemplatesService } from "src/templates/templates.service";
import { WorkspaceGuard } from "src/workspaces/guards/workspace.guard";
import { SendProvidersController } from "./send-providers.controller";
import { SendProvidersService } from "./send-providers.service";
import { TemplateTestSendController } from "./template-test-send.controller";
import { TestSendService } from "./test-send.service";

const id = "3f0e8f3c-6d0b-4a53-9d0e-0f4f7c1f7a11";
const path = `/api/workspaces/${id}/send-providers`;
const valid = {
  type: "resend",
  name: "Main",
  fromName: "Acme",
  fromEmail: "news@acme.test",
  credentials: { apiKey: "key" },
};

describe("send provider routes", () => {
  let app: INestApplication<App>;
  const providers = { create: jest.fn(), update: jest.fn() };
  const testSend = { sendTest: jest.fn() };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SendProvidersController, TemplateTestSendController],
      providers: [
        { provide: SendProvidersService, useValue: providers },
        { provide: TestSendService, useValue: testSend },
        {
          provide: TemplatesService,
          useValue: { getTemplate: () => Promise.resolve({ content: {} }) },
        },
      ],
    })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => jest.clearAllMocks());
  afterAll(() => app.close());

  it("passes parsed input to the service", async () => {
    await request(app.getHttpServer()).post(path).send(valid).expect(201);
    expect(providers.create).toHaveBeenCalledWith(id, valid);
  });

  it.each([
    {},
    { ...valid, type: "postmark" },
    { ...valid, credentials: {} },
    { ...valid, fromEmail: "a@b.test\r\nBcc: x@evil.test" },
  ])("rejects an invalid provider %j", async (body) => {
    const response = await request(app.getHttpServer())
      .post(path)
      .send(body)
      .expect(400);
    expect((response.body as ApiFailure).error.code).toBe("VALIDATION_ERROR");
    expect(providers.create).not.toHaveBeenCalled();
  });

  it("rejects an invalid update", async () => {
    const server = app.getHttpServer();
    await request(server)
      .patch(`${path}/${id}`)
      .send({ type: "resend" })
      .expect(400);
    await request(server)
      .patch(`${path}/${id}`)
      .send({ type: "resend", isDefault: false })
      .expect(400);
    await request(server).patch(`${path}/nope`).send(valid).expect(400);
    expect(providers.update).not.toHaveBeenCalled();
  });

  it("rejects a recipient on a template test send", async () => {
    await request(app.getHttpServer())
      .post(`/api/workspaces/${id}/templates/${id}/test-send`)
      .send({ to: "x@evil.test" })
      .expect(400);
    expect(testSend.sendTest).not.toHaveBeenCalled();
  });
});
