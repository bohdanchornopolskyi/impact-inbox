import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { campaigns, db, listMembers, recipientSends } from "@repo/db";
import { type CampaignDetailData, type CampaignStatus } from "@repo/shared";
import request from "supertest";
import { App } from "supertest/types";
import { CampaignSenderService } from "../src/campaigns/campaign-sender.service";
import { SendQueueService } from "../src/campaigns/send-queue.service";
import { SendWorkerService } from "../src/campaigns/send-worker.service";
import {
  SendProviderError,
  type DeliverInput,
  type DeliverResult,
} from "../src/send-providers/send-provider";
import { SendProvidersService } from "../src/send-providers/send-providers.service";
import { createE2eApp } from "./helpers/create-e2e-app";

const password = "TestPass1!";
const physicalAddress = {
  streetLine1: "1 High Street",
  streetLine2: "",
  city: "Leeds",
  state: "",
  postalCode: "LS1",
  country: "UK",
};

describe("Campaigns (e2e)", () => {
  let app: INestApplication<App>;
  let sender: CampaignSenderService;
  let token: string;
  let userEmail: string;
  let workspaceId: string;
  let templateId: string;
  let listId: string;
  let emails: string[];
  const originalSecret = process.env.APP_SECRET;
  const deliver = jest.fn<Promise<DeliverResult>, [DeliverInput]>();

  // Holds jobs until runJobs, so the specs don't need Redis.
  const campaignJobs: string[] = [];
  const recipientJobs: string[] = [];
  const queue = {
    available: true,
    isAvailable: () => Promise.resolve(queue.available),
    assertAvailable: (): Promise<void> =>
      SendQueueService.prototype.assertAvailable.call(queue),
    addCampaign: (id: string) => {
      campaignJobs.push(id);
      return Promise.resolve();
    },
    addRecipients: (ids: string[]) => {
      recipientJobs.push(...ids);
      return Promise.resolve();
    },
  };
  const runJobs = async () => {
    for (const id of campaignJobs.splice(0)) {
      await sender.startCampaign(id);
    }
    for (const id of recipientJobs.splice(0)) {
      await sender.sendRecipient(id, 1);
    }
  };

  type Method = "get" | "post" | "patch" | "delete";
  const call = (method: Method, path: string, auth = token) =>
    request(app.getHttpServer())
      [method](`/api/workspaces${path}`)
      .set("Authorization", `Bearer ${auth}`);

  async function signUp() {
    const email = `campaigns-e2e-${randomUUID()}@example.com`;
    const response = await request(app.getHttpServer())
      .post("/api/auth/sign-up")
      .send({
        email,
        name: "Campaigns E2E",
        password,
        confirmPassword: password,
      })
      .expect(201);
    const auth = response.body.data.token as string;
    const workspaces = await call("get", "", auth).expect(200);
    return {
      email,
      token: auth,
      workspaceId: workspaces.body.data[0].id as string,
    };
  }

  async function createProvider(workspace = workspaceId, auth = token) {
    const response = await call("post", `/${workspace}/send-providers`, auth)
      .send({
        name: "Resend",
        type: "resend",
        fromName: "Acme",
        fromEmail: "news@acme.test",
        credentials: { apiKey: "not-a-real-key" },
      })
      .expect(201);
    return response.body.data.id as string;
  }

  async function createCampaign(fields: object = {}): Promise<string> {
    const response = await call("post", `/${workspaceId}/campaigns`)
      .send({
        name: "Spring",
        templateId,
        listId,
        subject: "Hi {{firstName}}",
        ...fields,
      })
      .expect(201);
    return response.body.data.id as string;
  }

  const pathOf = (id: string) => `/${workspaceId}/campaigns/${id}`;

  async function expectStatus(
    id: string,
    status: CampaignStatus,
  ): Promise<CampaignDetailData> {
    await runJobs();
    const response = await call("get", pathOf(id)).expect(200);
    expect(response.body.data).toMatchObject({ status });
    return response.body.data as CampaignDetailData;
  }

  const send = (id: string) => call("post", `${pathOf(id)}/send`);

  beforeAll(async () => {
    process.env.APP_SECRET = "campaigns-e2e-secret-campaigns-e2e-secret";
    app = await createE2eApp((builder) =>
      builder
        .overrideProvider(SendQueueService)
        .useValue(queue)
        .overrideProvider(SendWorkerService)
        .useValue({}),
    );
    sender = app.get(CampaignSenderService);

    // Everything about the lookup is real except the last step to the provider.
    const providers = app.get(SendProvidersService);
    const getForSending = providers.getForSending.bind(providers);
    jest
      .spyOn(providers, "getForSending")
      .mockImplementation(async (workspace, id) => ({
        ...(await getForSending(workspace, id)),
        provider: { deliver },
      }));

    ({ token, workspaceId, email: userEmail } = await signUp());
    await call("patch", `/${workspaceId}`).send({ physicalAddress }).expect(200);
    const template = await call("post", `/${workspaceId}/templates`)
      .send({ name: "Welcome" })
      .expect(201);
    templateId = template.body.data.id;
    const list = await call("post", `/${workspaceId}/contact-lists`)
      .send({ name: "News" })
      .expect(201);
    listId = list.body.data.id;

    emails = ["ann", "bob", "cat"].map(
      (name) => `${name}-${randomUUID()}@example.com`,
    );
    const contactIds: string[] = [];
    for (const email of emails) {
      const member = await call(
        "post",
        `/${workspaceId}/contact-lists/${listId}/members`,
      )
        .send({ email, firstName: "Pat" })
        .expect(201);
      contactIds.push(member.body.data.contactId as string);
    }
    await call("patch", `/${workspaceId}/contacts/${contactIds[2]}`)
      .send({ globalUnsubscribed: true })
      .expect(200);
    await createProvider();
  });

  beforeEach(() => {
    queue.available = true;
    campaignJobs.length = 0;
    recipientJobs.length = 0;
    deliver.mockReset().mockImplementation(({ idempotencyKey }) =>
      Promise.resolve({ providerMessageId: `message-${idempotencyKey}` }),
    );
  });

  afterAll(async () => {
    await app.close();
    if (originalSecret === undefined) {
      delete process.env.APP_SECRET;
    } else {
      process.env.APP_SECRET = originalSecret;
    }
  });

  it("sends one email to each eligible contact", async () => {
    const id = await createCampaign();
    const audience = await call("get", `${pathOf(id)}/audience`).expect(200);
    expect(audience.body.data).toEqual({ eligibleCount: 2 });

    const clicks = await Promise.all([send(id), send(id)]);
    expect(clicks.map(({ status }) => status).sort()).toEqual([202, 409]);

    const sent = await expectStatus(id, "sent");
    expect(sent.recipientCounts).toEqual({
      queued: 0,
      sending: 0,
      sent: 2,
      failed: 0,
    });
    expect(sent.templateRevisionId).not.toBeNull();
    expect(sent.sendProviderId).not.toBeNull();
    expect(sent.sentAt).not.toBeNull();
    expect(sent.failureReason).toBeNull();
    expect(deliver.mock.calls.map(([{ to }]) => to).sort()).toEqual(
      emails.slice(0, 2).sort(),
    );
    expect(deliver.mock.calls[0]![0].subject).toBe("Hi Pat");

    const rows = await db
      .select()
      .from(recipientSends)
      .where(eq(recipientSends.campaignId, id));
    for (const row of rows) {
      expect(row.providerMessageId).toBe(`message-${row.id}`);
    }
    expect(new Set(rows.map((row) => row.unsubscribeToken)).size).toBe(2);

    await sender.startCampaign(id);
    await sender.sendRecipient(rows[0]!.id, 1);
    expect(deliver).toHaveBeenCalledTimes(2);

    await call("patch", pathOf(id)).send({ name: "Late" }).expect(409);
    await call("delete", pathOf(id)).expect(409);
    const copy = await call("post", `${pathOf(id)}/duplicate`).expect(201);
    expect(copy.body.data).toMatchObject({
      name: "Spring (copy)",
      status: "draft",
      templateRevisionId: null,
      startedAt: null,
      listId,
      recipientCounts: { sent: 0 },
    });
  });

  it("reuses the latest revision until the working copy changes", async () => {
    const ids = [await createCampaign(), await createCampaign()];
    const revisions: (string | null)[] = [];
    for (const id of ids) {
      await send(id).expect(202);
      revisions.push((await expectStatus(id, "sent")).templateRevisionId);
    }
    expect(revisions[0]).toBe(revisions[1]);

    const template = await call(
      "get",
      `/${workspaceId}/templates/${templateId}`,
    ).expect(200);
    const { content, updatedAt } = template.body.data;
    content.settings.preheader = "Changed";
    await call("patch", `/${workspaceId}/templates/${templateId}`)
      .send({ content, expectedUpdatedAt: updatedAt })
      .expect(200);
    const changed = await createCampaign();
    await send(changed).expect(202);
    const { templateRevisionId } = await expectStatus(changed, "sent");
    expect(templateRevisionId).not.toBe(revisions[0]);
  });

  it("fails the campaign when the provider refuses every email", async () => {
    deliver.mockRejectedValue(new SendProviderError("Domain not verified"));
    const id = await createCampaign();
    await send(id).expect(202);
    const failed = await expectStatus(id, "failed");
    expect(failed.failureReason).toBe(
      "No email could be sent. Domain not verified",
    );
    expect(failed.sentAt).toBeNull();
    expect(failed.recipientCounts.failed).toBe(2);
  });

  it("queues a recipient again after a rate limit", async () => {
    deliver.mockRejectedValueOnce(new SendProviderError("Slow", [], true));
    const id = await createCampaign();
    await send(id).expect(202);
    const { recipientCounts } = await expectStatus(id, "sending");
    expect(recipientCounts).toMatchObject({ queued: 1, sent: 1 });
    await queue.addCampaign(id);
    await expectStatus(id, "sent");
    expect(deliver).toHaveBeenCalledTimes(3);
  });

  it("skips a contact who unsubscribes after queuing", async () => {
    const id = await createCampaign();
    deliver.mockImplementationOnce(async ({ idempotencyKey, to }) => {
      const other = emails.slice(0, 2).find((email) => email !== to)!;
      const contacts = await call(
        "get",
        `/${workspaceId}/contacts?search=${other}`,
      );
      await db
        .update(listMembers)
        .set({ status: "unsubscribed" })
        .where(eq(listMembers.contactId, contacts.body.data[0].id));
      return { providerMessageId: idempotencyKey };
    });
    await send(id).expect(202);
    const { recipientCounts } = await expectStatus(id, "sent");
    await db
      .update(listMembers)
      .set({ status: "subscribed" })
      .where(eq(listMembers.listId, listId));
    expect(recipientCounts).toMatchObject({ sent: 1, failed: 0, queued: 0 });
  });

  it("stops when the provider is deleted mid-send", async () => {
    const sendProviderId = await createProvider();
    const id = await createCampaign({ sendProviderId });
    deliver.mockImplementationOnce(async ({ idempotencyKey }) => {
      await call("delete", `/${workspaceId}/send-providers/${sendProviderId}`);
      return { providerMessageId: idempotencyKey };
    });
    await send(id).expect(202);
    const campaign = await expectStatus(id, "sent");
    expect(campaign.failureReason).toBe("The send provider was deleted.");
    expect(campaign.recipientCounts).toMatchObject({ sent: 1, failed: 1 });
  });

  it("schedules, cancels and sends when due", async () => {
    const id = await createCampaign();
    const makeDue = () =>
      db
        .update(campaigns)
        .set({ scheduledAt: new Date(Date.now() - 1000) })
        .where(eq(campaigns.id, id));
    const schedule = () =>
      call("post", `${pathOf(id)}/schedule`)
        .send({ scheduledAt: new Date(Date.now() + 3_600_000).toISOString() })
        .expect(201);

    await schedule();
    await call("patch", pathOf(id)).send({ name: "Late" }).expect(409);
    await sender.sweep();
    await expectStatus(id, "scheduled");

    const cancelled = await call("post", `${pathOf(id)}/cancel`).expect(201);
    expect(cancelled.body.data).toMatchObject({
      status: "draft",
      scheduledAt: null,
    });

    await schedule();
    await makeDue();
    queue.available = false;
    await sender.sweep();
    await expectStatus(id, "scheduled");
    expect(deliver).not.toHaveBeenCalled();

    queue.available = true;
    await sender.sweep();
    await expectStatus(id, "sent");
    expect(deliver).toHaveBeenCalledTimes(2);
    await call("post", `${pathOf(id)}/cancel`).expect(409);
  });

  it("recovers a stranded campaign without sending twice", async () => {
    const id = await createCampaign();
    await send(id).expect(202);
    await expectStatus(id, "sent");
    const [first, second] = await db
      .select()
      .from(recipientSends)
      .where(eq(recipientSends.campaignId, id));
    const longAgo = new Date(Date.now() - 3_600_000);
    await db
      .update(recipientSends)
      .set({ status: "sending", updatedAt: longAgo })
      .where(eq(recipientSends.id, first!.id));
    await db
      .update(recipientSends)
      .set({ status: "queued", updatedAt: longAgo })
      .where(eq(recipientSends.id, second!.id));
    await db
      .update(campaigns)
      .set({ status: "sending", updatedAt: longAgo })
      .where(eq(campaigns.id, id));
    deliver.mockClear();

    await sender.sweep();
    await expectStatus(id, "sending");
    await sender.sweep(new Date(Date.now() + 6 * 60 * 1000));
    const { recipientCounts } = await expectStatus(id, "sent");
    expect(recipientCounts).toMatchObject({ sent: 1, failed: 1 });
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0]![0].idempotencyKey).toBe(second!.id);
  });

  it("explains what is missing and keeps the draft", async () => {
    const id = await createCampaign({ listId: null, subject: null });
    const response = await send(id).expect(400);
    expect(response.body.error.details).toEqual([
      "The campaign has no contact list.",
      "The campaign has no subject line.",
    ]);
    await expectStatus(id, "draft");
    const deleted = await call("delete", pathOf(id)).expect(200);
    expect(deleted.body).toEqual({ data: { success: true } });
    await call("get", pathOf(id)).expect(404);
  });

  it("returns 503 and keeps the draft without a queue", async () => {
    queue.available = false;
    const id = await createCampaign();
    await send(id).expect(503);
    await expectStatus(id, "draft");
  });

  it("sends a test to the signed-in user only", async () => {
    const id = await createCampaign();
    const response = await call("post", `${pathOf(id)}/test-send`)
      .send({})
      .expect(201);
    expect(response.body.data).toEqual({ sentTo: userEmail });
    expect(deliver.mock.calls[0]![0]).toMatchObject({
      to: userEmail,
      subject: "[Test] Hi Alex",
    });
    await call("post", `${pathOf(id)}/test-send`)
      .send({ to: "other@example.com" })
      .expect(400);
    const { recipientCounts } = await expectStatus(id, "draft");
    expect(recipientCounts.sent).toBe(0);
  });

  it("keeps workspaces apart", async () => {
    const other = await signUp();
    const id = await createCampaign();
    await call("get", pathOf(id), other.token).expect(403);
    await call("post", `${pathOf(id)}/send`, other.token).expect(403);
    const otherCampaigns = `/${other.workspaceId}/campaigns`;
    await call("get", `${otherCampaigns}/${id}`, other.token).expect(404);
    await call("post", otherCampaigns, other.token)
      .send({ name: "Stolen", templateId })
      .expect(404);

    const template = await call(
      "post",
      `/${other.workspaceId}/templates`,
      other.token,
    )
      .send({ name: "Own" })
      .expect(201);
    const providers = await call("get", `/${workspaceId}/send-providers`);
    const sendProviderId = providers.body.data[0].id as string;
    for (const reference of [{ listId }, { sendProviderId }]) {
      await call("post", otherCampaigns, other.token)
        .send({
          name: "Stolen",
          templateId: template.body.data.id,
          ...reference,
        })
        .expect(404);
    }
  });
});
