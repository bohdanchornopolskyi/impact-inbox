import { INestApplication, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { App } from "supertest/types";
import { configureApp } from "src/configure-app";
import { UnsubscribeController } from "./unsubscribe.controller";
import { UnsubscribeService } from "./unsubscribe.service";

describe("UnsubscribeController", () => {
  const service = { preview: jest.fn(), unsubscribe: jest.fn() };
  let app: INestApplication<App>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [UnsubscribeController],
      providers: [{ provide: UnsubscribeService, useValue: service }],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => jest.resetAllMocks());
  afterAll(() => app.close());

  it("accepts the one-click form body and stays list-scoped", async () => {
    await request(app.getHttpServer())
      .post("/api/unsubscribe/one-click/token-1")
      .type("form")
      .send("List-Unsubscribe=One-Click")
      .expect(200);

    expect(service.unsubscribe).toHaveBeenCalledWith({
      token: "token-1",
      list: true,
    });
  });

  it("never unsubscribes on GET", async () => {
    const server = app.getHttpServer();
    await request(server).get("/api/unsubscribe/one-click/token-1").expect(404);
    await request(server).get("/api/unsubscribe?token=token-1").expect(404);
    await request(server).get("/api/unsubscribe/preview?token=token-1");

    expect(service.unsubscribe).not.toHaveBeenCalled();
  });

  it("returns 404 for unknown tokens and 400 without a choice", async () => {
    service.unsubscribe.mockRejectedValue(new NotFoundException());
    const server = app.getHttpServer();
    await request(server).post("/api/unsubscribe/one-click/nope").expect(404);
    await request(server)
      .post("/api/unsubscribe")
      .send({ token: "token-1" })
      .expect(400);
  });
});
