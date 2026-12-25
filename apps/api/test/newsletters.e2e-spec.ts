import { INestApplication } from "@nestjs/common";
import {
  type CampaignData,
  type CampaignDetailData,
  type TemplateData,
} from "@repo/shared";
import { App } from "supertest/types";
import { callApi, dataOf, signUp, type TestUser } from "./helpers/api";
import { createE2eApp, withoutSendQueue } from "./helpers/create-e2e-app";

type Account = TestUser & {
  templateId: string;
  listId: string;
  sendProviderId: string;
};

describe("Newsletters (e2e)", () => {
  let app: INestApplication<App>;
  let owner: Account;
  let other: Account;

  type Method = "get" | "post" | "patch" | "delete";
  const call = (method: Method, path: string, token = owner.token) =>
    callApi(app, method, `/workspaces${path}`, token);

  async function createAccount(): Promise<Account> {
    const user = await signUp(app);
    const { token, workspaceId } = user;
    const create = async (path: string, body: object) => {
      const created = await call("post", `/${workspaceId}/${path}`, token)
        .send(body)
        .expect(201);
      return dataOf(created).id;
    };
    return {
      ...user,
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
    return dataOf(response).id;
  }

  beforeAll(async () => {
    app = await createE2eApp(withoutSendQueue);
    owner = await createAccount();
    other = await createAccount();
  });

  afterAll(async () => {
    await app.close();
  });

  it("creates, lists, updates and deletes a newsletter", async () => {
    const id = await createNewsletter();
    const { listId, sendProviderId } = owner;
    const updated = await call("patch", pathOf(id))
      .send({ listId, sendProviderId, subject: "News" })
      .expect(200);
    expect(dataOf(updated)).toMatchObject({
      id,
      name: "Weekly",
      templateName: "Digest",
      listName: "Readers",
      sendProviderName: "Resend",
      subject: "News",
    });

    const listed = await call("get", pathOf()).expect(200);
    expect(dataOf(listed)).toEqual([dataOf(updated)]);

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
    const edition = dataOf<CampaignDetailData>(created);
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
    expect(
      dataOf<CampaignData[]>(history).map((campaign) => campaign.id),
    ).toEqual([edition.id]);

    await call("patch", pathOf(id)).send({ subject: null }).expect(200);
    await call("delete", pathOf(id)).expect(200);
    const kept = await call("get", `${campaigns}/${edition.id}`).expect(200);
    expect(dataOf(kept)).toMatchObject({
      newsletterId: null,
      subject: "Hi {{firstName}}",
    });
  });

  it("refuses an archived template", async () => {
    const template = await call("post", `/${owner.workspaceId}/templates`)
      .send({ name: "Old" })
      .expect(201);
    const { id: templateId, updatedAt } = dataOf<TemplateData>(template);
    const id = await createNewsletter({ templateId });
    await call("patch", `/${owner.workspaceId}/templates/${templateId}`)
      .send({
        archived: true,
        expectedUpdatedAt: updatedAt,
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
    await callApi(
      app,
      "post",
      `/organizations/${owner.organizationId}/members`,
      owner.token,
    )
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
    expect(dataOf(unchanged)).toMatchObject({
      name: "Weekly",
      templateId: owner.templateId,
      listId: null,
      sendProviderId: null,
    });
  });
});
