import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import {
  campaigns,
  contacts,
  db,
  emailEvents,
  recipientSends,
  workspaceMembers,
} from "@repo/db";
import request from "supertest";
import { App } from "supertest/types";
import { SendQueueService } from "../src/campaigns/send-queue.service";
import { SendWorkerService } from "../src/campaigns/send-worker.service";
import { createE2eApp } from "./helpers/create-e2e-app";

const password = "TestPass1!";

type Send = Partial<typeof recipientSends.$inferInsert> & {
  events?: Partial<typeof emailEvents.$inferInsert>[];
};

describe("Analytics (e2e)", () => {
  let app: INestApplication<App>;
  let owner: Awaited<ReturnType<typeof signUp>>;
  let templateId: string;

  const call = (method: "get" | "post", path: string, token = owner.token) =>
    request(app.getHttpServer())
      [method](`/api/workspaces${path}`)
      .set("Authorization", `Bearer ${token}`);

  async function signUp() {
    const response = await request(app.getHttpServer())
      .post("/api/auth/sign-up")
      .send({
        email: `analytics-e2e-${randomUUID()}@example.com`,
        name: "Analytics E2E",
        password,
        confirmPassword: password,
      })
      .expect(201);
    const token = response.body.data.token as string;
    const workspaces = await request(app.getHttpServer())
      .get("/api/workspaces")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const workspaceId = workspaces.body.data[0].id as string;
    const [membership] = await db
      .select()
      .from(workspaceMembers)
      .where(eq(workspaceMembers.workspaceId, workspaceId));
    return { token, userId: membership!.userId, workspaceId };
  }

  async function createTemplate(): Promise<string> {
    const response = await call("post", `/${owner.workspaceId}/templates`)
      .send({ name: "Welcome" })
      .expect(201);
    return response.body.data.id as string;
  }

  async function createCampaign(sends: Send[], template = templateId) {
    const [campaign] = await db
      .insert(campaigns)
      .values({
        workspaceId: owner.workspaceId,
        templateId: template,
        name: "Spring",
        status: "sent",
      })
      .returning();
    for (const { events = [], ...send } of sends) {
      const [row] = await db
        .insert(recipientSends)
        .values({
          campaignId: campaign!.id,
          email: `${randomUUID()}@example.com`,
          unsubscribeToken: randomUUID(),
          status: "sent",
          ...send,
        })
        .returning();
      for (const event of events) {
        await db.insert(emailEvents).values({
          recipientSendId: row!.id,
          type: "opened",
          source: "provider",
          occurredAt: new Date(),
          ...event,
        });
      }
    }
    return campaign!.id;
  }

  const pathOf = (kind: "campaigns" | "templates", id: string) =>
    `/${owner.workspaceId}/${kind}/${id}/analytics`;

  async function read(kind: "campaigns" | "templates", id: string) {
    const response = await call("get", pathOf(kind, id)).expect(200);
    return response.body.data;
  }

  beforeAll(async () => {
    app = await createE2eApp((builder) =>
      builder
        .overrideProvider(SendQueueService)
        .useValue({})
        .overrideProvider(SendWorkerService)
        .useValue({}),
    );
    owner = await signUp();
    templateId = await createTemplate();
  });

  afterAll(() => app.close());

  it("counts each recipient once and only emails that were sent", async () => {
    const id = await createCampaign([
      {
        unsubscribedAt: new Date(),
        events: [
          { type: "delivered" },
          { type: "opened", source: "platform" },
          { type: "opened", source: "platform" },
          { type: "opened" },
          { type: "clicked", source: "platform", url: "https://a.test" },
          { type: "clicked", source: "platform", url: "https://b.test" },
        ],
      },
      { events: [{ type: "clicked", source: "platform" }] },
      {
        events: [{ type: "bounced", bounceType: "soft" }, { type: "bounced" }],
      },
      { events: [{ type: "delivered" }, { type: "complained" }] },
      { status: "failed", events: [{ type: "opened", source: "platform" }] },
      { status: "queued" },
    ]);

    expect(await read("campaigns", id)).toEqual({
      campaignId: id,
      recipients: 6,
      sent: 4,
      failed: 1,
      reportedSends: 4,
      delivered: 2,
      uniqueOpens: 1,
      uniqueClicks: 2,
      bounces: 1,
      complaints: 1,
      unsubscribes: 1,
    });
  });

  it("returns null for what a provider without webhooks can't tell", async () => {
    const id = await createCampaign([
      { events: [{ type: "opened", source: "platform" }] },
      {},
    ]);
    expect(await read("campaigns", id)).toMatchObject({
      sent: 2,
      reportedSends: 0,
      delivered: null,
      bounces: null,
      complaints: null,
      uniqueOpens: 1,
      uniqueClicks: 0,
    });
  });

  it("handles a campaign and a template without recipients", async () => {
    const template = await createTemplate();
    const zero = {
      recipients: 0,
      sent: 0,
      failed: 0,
      reportedSends: 0,
      delivered: null,
      uniqueOpens: 0,
      uniqueClicks: 0,
      bounces: null,
      complaints: null,
      unsubscribes: 0,
    };
    expect(await read("templates", template)).toEqual({
      templateId: template,
      ...zero,
    });
    const id = await createCampaign([], template);
    expect(await read("campaigns", id)).toEqual({ campaignId: id, ...zero });
  });

  it("keeps counting a recipient whose contact was deleted", async () => {
    const [contact] = await db
      .insert(contacts)
      .values({
        workspaceId: owner.workspaceId,
        email: `${randomUUID()}@example.com`,
      })
      .returning();
    const id = await createCampaign([
      { contactId: contact!.id, events: [{ type: "opened" }] },
    ]);
    const before = await read("campaigns", id);
    await db.delete(contacts).where(eq(contacts.id, contact!.id));
    expect(await read("campaigns", id)).toEqual(before);
    expect(before).toMatchObject({ sent: 1, uniqueOpens: 1 });
  });

  it("adds up a template's campaigns and lists them", async () => {
    const template = await createTemplate();
    const ids = [
      await createCampaign([{ events: [{ type: "delivered" }] }, {}], template),
      await createCampaign([{}, {}, {}], template),
    ];
    expect(await read("templates", template)).toMatchObject({
      templateId: template,
      sent: 5,
      reportedSends: 2,
      delivered: 1,
      bounces: 0,
    });

    const list = await call(
      "get",
      `/${owner.workspaceId}/campaigns?templateId=${template}`,
    ).expect(200);
    expect(
      (list.body.data as { id: string }[]).map((item) => item.id).sort(),
    ).toEqual(ids.sort());
  });

  it("lets members read and hides other workspaces", async () => {
    const id = await createCampaign([{}]);
    const other = await signUp();
    for (const [kind, target] of [
      ["campaigns", id],
      ["templates", templateId],
    ] as const) {
      await call(
        "get",
        `/${other.workspaceId}/${kind}/${target}/analytics`,
        other.token,
      ).expect(404);
      const outside = await call("get", pathOf(kind, target), other.token);
      expect([403, 404]).toContain(outside.status);
      await call("get", pathOf(kind, "not-a-uuid")).expect(400);
      await call("get", pathOf(kind, randomUUID())).expect(404);
    }

    await db.insert(workspaceMembers).values({
      workspaceId: owner.workspaceId,
      userId: other.userId,
      role: "member",
    });
    await call("get", pathOf("campaigns", id), other.token).expect(200);
    await call("get", pathOf("templates", templateId), other.token).expect(200);
  });
});
