import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import request from "supertest";
import { App } from "supertest/types";
import { SendQueueService } from "../src/campaigns/send-queue.service";
import { SendWorkerService } from "../src/campaigns/send-worker.service";
import { createE2eApp } from "./helpers/create-e2e-app";

const password = "TestPass1!";

type Account = {
  email: string;
  token: string;
  workspaceId: string;
  templateId: string;
  listId: string;
  sendProviderId: string;
};

describe("Newsletters (e2e)", () => {
  let app: INestApplication<App>;
  let owner: Account;
  let other: Account;
  const originalSecret = process.env.APP_SECRET;

  type Method = "get" | "post" | "patch" | "delete";
  const call = (method: Method, path: string, token = owner.token) =>
    request(app.getHttpServer())
      [method](`/api/workspaces${path}`)
      .set("Authorization", `Bearer ${token}`);

  async function createAccount(): Promise<Account> {
    const email = `newsletters-e2e-${randomUUID()}@example.com`;
    const response = await request(app.getHttpServer())
      .post("/api/auth/sign-up")
      .send({
        email,
        name: "Newsletters E2E",
        password,
        confirmPassword: password,
      })
      .expect(201);
    const token = response.body.data.token as string;
    const workspaces = await call("get", "", token).expect(200);
    const workspaceId = workspaces.body.data[0].id as string;
    const create = async (path: string, body: object) => {
      const created = await call("post", `/${workspaceId}/${path}`, token)
        .send(body)
        .expect(201);
      return created.body.data.id as string;
    };
    return {
      email,
      token,
      workspaceId,
      templateId: await create("templates", { name: "Digest" }),
      listId: await create("contact-lists", { name: "Readers" }),
      sendProviderId: await create("send-providers", {
        name: "Resend",
        type: "resend",
        fromName: "Acme",
        fromEmail: "news@acme.test",
        credentials: { apiKey: "not-a-real-key" },
      }),
    };
  }

  const pathOf = (id = "", account = owner) =>
    `/${account.workspaceId}/newsletters${id && `/${id}`}`;

  async function createNewsletter(fields: object = {}): Promise<string> {
    const response = await call("post", pathOf())
      .send({ name: "Weekly", templateId: owner.templateId, ...fields })
      .expect(201);
    return response.body.data.id as string;
  }

  beforeAll(async () => {
    process.env.APP_SECRET = "newsletters-e2e-secret-newsletters-e2e";
    app = await createE2eApp((builder) =>
      builder
        .overrideProvider(SendQueueService)
        .useValue({})
        .overrideProvider(SendWorkerService)
        .useValue({}),
    );
    owner = await createAccount();
    other = await createAccount();
  });

  afterAll(async () => {
    await app.close();
    if (originalSecret === undefined) {
      delete process.env.APP_SECRET;
    } else {
      process.env.APP_SECRET = originalSecret;
    }
  });

  it("creates, lists, updates and deletes a newsletter", async () => {
    const id = await createNewsletter();
    const { listId, sendProviderId } = owner;
    const updated = await call("patch", pathOf(id))
      .send({ listId, sendProviderId, subject: "News" })
      .expect(200);
    expect(updated.body.data).toMatchObject({
      id,
      name: "Weekly",
      templateName: "Digest",
      listName: "Readers",
      sendProviderName: "Resend",
      subject: "News",
    });

    const listed = await call("get", pathOf()).expect(200);
    expect(listed.body.data).toEqual([updated.body.data]);

    await call("patch", pathOf(id)).send({}).expect(400);
    await call("post", pathOf()).send({ name: "No template" }).expect(400);
    await call("get", pathOf("not-a-uuid")).expect(400);

    const deleted = await call("delete", pathOf(id)).expect(200);
    expect(deleted.body).toEqual({ data: { success: true } });
    await call("get", pathOf(id)).expect(404);
    await call("delete", pathOf(id)).expect(404);
  });

  it("creates draft editions and keeps them after a delete", async () => {
    const { templateId, listId, sendProviderId } = owner;
    const id = await createNewsletter({
      listId,
      sendProviderId,
      subject: "Hi {{firstName}}",
    });
    const created = await call("post", `${pathOf(id)}/editions`).expect(201);
    const edition = created.body.data;
    expect(edition).toMatchObject({
      status: "draft",
      newsletterId: id,
      templateId,
      listId,
      sendProviderId,
      subject: "Hi {{firstName}}",
      recipientCounts: { queued: 0, sent: 0 },
    });
    expect(edition.name).toMatch(/^Weekly, /);

    const campaigns = `/${owner.workspaceId}/campaigns`;
    await call("post", campaigns)
      .send({ name: "One-off", templateId })
      .expect(201);
    const history = await call("get", `${campaigns}?newsletterId=${id}`).expect(
      200,
    );
    expect(history.body.data).toHaveLength(1);
    expect(history.body.data[0].id).toBe(edition.id);

    await call("patch", pathOf(id)).send({ subject: null }).expect(200);
    await call("delete", pathOf(id)).expect(200);
    const kept = await call("get", `${campaigns}/${edition.id}`).expect(200);
    expect(kept.body.data).toMatchObject({
      newsletterId: null,
      subject: "Hi {{firstName}}",
    });
  });

  it("refuses an archived template", async () => {
    const template = await call("post", `/${owner.workspaceId}/templates`)
      .send({ name: "Old" })
      .expect(201);
    const templateId = template.body.data.id as string;
    const id = await createNewsletter({ templateId });
    await call("patch", `/${owner.workspaceId}/templates/${templateId}`)
      .send({
        archived: true,
        expectedUpdatedAt: template.body.data.updatedAt,
      })
      .expect(200);

    await call("post", pathOf()).send({ name: "New", templateId }).expect(400);
    await call("patch", pathOf(id)).send({ templateId }).expect(400);
    await call("post", `${pathOf(id)}/editions`).expect(400);
    await call("patch", pathOf(id)).send({ name: "Renamed" }).expect(200);
  });

  it("lets members read but not write", async () => {
    const id = await createNewsletter();
    const member = await createAccount();
    const workspace = await call("get", `/${owner.workspaceId}`).expect(200);
    const { organizationId } = workspace.body.data;
    await request(app.getHttpServer())
      .post(`/api/organizations/${organizationId}/members`)
      .set("Authorization", `Bearer ${owner.token}`)
      .send({ email: member.email, role: "member" })
      .expect(201);
    await call("post", `/${owner.workspaceId}/members`)
      .send({ email: member.email, role: "member" })
      .expect(201);

    await call("get", pathOf(), member.token).expect(200);
    await call("get", pathOf(id), member.token).expect(200);
    await call("post", pathOf(), member.token)
      .send({ name: "Mine", templateId: owner.templateId })
      .expect(403);
    await call("patch", pathOf(id), member.token)
      .send({ name: "Mine" })
      .expect(403);
    await call("delete", pathOf(id), member.token).expect(403);
    await call("post", `${pathOf(id)}/editions`, member.token).expect(403);
  });

  it("keeps workspaces apart", async () => {
    const id = await createNewsletter();
    await call("get", pathOf(id), other.token).expect(403);
    await call("post", `${pathOf(id)}/editions`, other.token).expect(403);

    const foreign = pathOf(id, other);
    await call("get", foreign, other.token).expect(404);
    await call("patch", foreign, other.token)
      .send({ name: "Stolen" })
      .expect(404);
    await call("delete", foreign, other.token).expect(404);
    await call("post", `${foreign}/editions`, other.token).expect(404);

    const { templateId, listId, sendProviderId } = other;
    for (const reference of [{ templateId }, { listId }, { sendProviderId }]) {
      await call("post", pathOf())
        .send({ name: "Mixed", templateId: owner.templateId, ...reference })
        .expect(404);
      await call("patch", pathOf(id)).send(reference).expect(404);
    }
    const unchanged = await call("get", pathOf(id)).expect(200);
    expect(unchanged.body.data).toMatchObject({
      name: "Weekly",
      templateId: owner.templateId,
      listId: null,
      sendProviderId: null,
    });
  });
});
