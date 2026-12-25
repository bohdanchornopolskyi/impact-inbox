import { INestApplication } from "@nestjs/common";
import { createHmac, randomUUID } from "crypto";
import { asc, eq } from "drizzle-orm";
import {
  campaigns,
  db,
  emailEvents,
  recipientSends,
  sendProviders,
} from "@repo/db";
import request from "supertest";
import { App } from "supertest/types";
import { EmailEventsService } from "../src/tracking/email-events.service";
import { createTrackingLinks } from "../src/tracking/tracking-links";
import { createE2eApp } from "./helpers/create-e2e-app";

const password = "TestPass1!";
const secretBytes = Buffer.from("e2e-resend-webhook-secret");
const webhookSecret = `whsec_${secretBytes.toString("base64")}`;
const mailchimpUrl = "http://localhost:4000/api/webhooks/mailchimp";
const target = "https://shop.test/sale?utm=spring&x=1";

describe("Tracking (e2e)", () => {
  let app: INestApplication<App>;
  let token: string;
  let workspaceId: string;
  let templateId: string;
  const providerIds = { resend: "", mailchimp: "" };

  const api = (method: "get" | "post" | "patch" | "delete", path: string) =>
    request(app.getHttpServer())
      [method](`/api/workspaces${path}`)
      .set("Authorization", `Bearer ${token}`);
  const visit = (url: string) =>
    request(app.getHttpServer()).get(url.replace("http://localhost:4000", ""));

  async function createContact(email = `t-${randomUUID()}@example.com`) {
    const response = await api("post", `/${workspaceId}/contacts`)
      .send({ email })
      .expect(201);
    return { id: response.body.data.id as string, email };
  }

  /** A sent campaign email, written directly so nothing is delivered. */
  async function createSend(
    contact: { id: string; email: string },
    type: keyof typeof providerIds = "resend",
    fields: Partial<typeof recipientSends.$inferInsert> = {},
  ) {
    const [campaign] = await db
      .insert(campaigns)
      .values({
        workspaceId,
        name: "Spring",
        templateId,
        sendProviderId: providerIds[type],
        status: "sent",
      })
      .returning();
    const [send] = await db
      .insert(recipientSends)
      .values({
        campaignId: campaign!.id,
        contactId: contact.id,
        email: contact.email,
        unsubscribeToken: randomUUID(),
        providerMessageId: randomUUID(),
        status: "sent",
        sentAt: new Date(),
        ...fields,
      })
      .returning();
    return { id: send!.id, messageId: send!.providerMessageId! };
  }

  const eventsOf = (sendId: string) =>
    db
      .select()
      .from(emailEvents)
      .where(eq(emailEvents.recipientSendId, sendId))
      .orderBy(asc(emailEvents.type));

  /** Opens and clicks are saved after the response. */
  async function waitForEvents(sendId: string, count: number) {
    for (let tries = 0; tries < 50; tries++) {
      if ((await eventsOf(sendId)).length >= count) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const events = await eventsOf(sendId);
    expect(events).toHaveLength(count);
    return events;
  }

  function resendWebhook(
    type: string,
    messageId: string,
    data: object = {},
    key = secretBytes,
  ) {
    const body = JSON.stringify({
      type,
      created_at: new Date().toISOString(),
      data: { email_id: messageId, ...data },
    });
    const id = `msg_${randomUUID()}`;
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", key)
      .update(`${id}.${timestamp}.${body}`)
      .digest("base64");
    return request(app.getHttpServer())
      .post("/api/webhooks/resend")
      .set("Content-Type", "application/json")
      .set("svix-id", id)
      .set("svix-timestamp", timestamp)
      .set("svix-signature", `v1,${signature}`)
      .send(body);
  }

  function mailchimpWebhook(events: object[], key = "e2e-hook-key") {
    const value = JSON.stringify(events);
    const signature = createHmac("sha1", key)
      .update(`${mailchimpUrl}mandrill_events${value}`)
      .digest("base64");
    return request(app.getHttpServer())
      .post("/api/webhooks/mailchimp")
      .type("form")
      .set("X-Mandrill-Signature", signature)
      .send(new URLSearchParams({ mandrill_events: value }).toString());
  }

  const bounce = (messageId: string, type: "Permanent" | "Transient") =>
    resendWebhook("email.bounced", messageId, { bounce: { type } }).expect(200);

  async function isSuppressed(contactId: string): Promise<boolean> {
    const contact = await api("get", `/${workspaceId}/contacts/${contactId}`);
    return contact.body.data.suppressedAt !== null;
  }

  beforeAll(async () => {
    delete process.env.API_ORIGIN;
    delete process.env.PORT;
    app = await createE2eApp();
    const signUp = await request(app.getHttpServer())
      .post("/api/auth/sign-up")
      .send({
        email: `tracking-e2e-${randomUUID()}@example.com`,
        name: "Tracking E2E",
        password,
        confirmPassword: password,
      })
      .expect(201);
    token = signUp.body.data.token;
    const workspaces = await api("get", "").expect(200);
    workspaceId = workspaces.body.data[0].id;
    const template = await api("post", `/${workspaceId}/templates`)
      .send({ name: "Welcome" })
      .expect(201);
    templateId = template.body.data.id;

    for (const [type, credentials] of [
      ["resend", { apiKey: "not-a-real-key", webhookSecret }],
      ["mailchimp", { apiKey: "not-a-real-key", webhookKey: "e2e-hook-key" }],
    ] as const) {
      const provider = await api("post", `/${workspaceId}/send-providers`)
        .send({
          type,
          name: type,
          fromName: "Acme",
          fromEmail: "news@acme.test",
          credentials,
        })
        .expect(201);
      expect(provider.body.data.webhookConfigured).toBe(true);
      expect(JSON.stringify(provider.body)).not.toMatch(/whsec_|hook-key/);
      providerIds[type] = provider.body.data.id;
    }
  });

  afterAll(() => app.close());

  it("redirects and records one click per link", async () => {
    const send = await createSend(await createContact());
    const { trackLink } = createTrackingLinks(send.id);
    for (let i = 0; i < 3; i++) {
      const response = await visit(trackLink(target)).expect(302);
      expect(response.headers.location).toBe(target);
      expect(response.headers["cache-control"]).toBe("no-store");
    }
    await visit(trackLink("https://shop.test/other")).expect(302);
    const events = await waitForEvents(send.id, 2);
    expect(events.map(({ url }) => url)).toContain(target);
    expect(events[0]).toMatchObject({ type: "clicked", source: "platform" });
  });

  it("never redirects to a link it didn't sign", async () => {
    const send = await createSend(await createContact());
    const link = createTrackingLinks(send.id).trackLink(target);
    const evil = Buffer.from("https://evil.test").toString("base64url");
    const forged = link.replace(/[^/]+$/, evil);
    const response = await visit(forged).expect(404);
    expect(response.headers.location).toBeUndefined();
    expect(await eventsOf(send.id)).toEqual([]);
  });

  it("counts an open once across the pixel and the provider", async () => {
    const send = await createSend(await createContact());
    const { openPixelUrl } = createTrackingLinks(send.id);
    await visit(openPixelUrl.replace(/[^/]+$/, "wrong")).expect(200);
    for (let i = 0; i < 2; i++) {
      const response = await visit(openPixelUrl).expect(200);
      expect(response.headers["content-type"]).toBe("image/gif");
      expect(response.headers["cache-control"]).toBe("no-store");
    }
    await waitForEvents(send.id, 1);
    await resendWebhook("email.opened", send.messageId).expect(200);
    const link = createTrackingLinks(send.id).trackLink(target);
    await visit(link).expect(302);
    await waitForEvents(send.id, 2);
    await resendWebhook("email.clicked", send.messageId, {
      click: { link },
    }).expect(200);
    expect((await eventsOf(send.id)).map(({ type }) => type)).toEqual([
      "clicked",
      "opened",
    ]);
  });

  it("still answers when recording fails or the contact is gone", async () => {
    const contact = await createContact();
    const send = await createSend(contact);
    const { trackLink, openPixelUrl } = createTrackingLinks(send.id);
    const record = jest
      .spyOn(app.get(EmailEventsService), "record")
      .mockRejectedValue(new Error("database down"));
    await visit(trackLink(target)).expect(302);
    await visit(openPixelUrl).expect(200);
    record.mockRestore();

    await api("delete", `/${workspaceId}/contacts/${contact.id}`).expect(200);
    await visit(trackLink(target)).expect(302);
    await waitForEvents(send.id, 1);
  });

  it("records deliveries once and ignores a wrong signature", async () => {
    const send = await createSend(await createContact());
    const wrong = Buffer.from("wrong");
    const refused = await resendWebhook(
      "email.delivered",
      send.messageId,
      {},
      wrong,
    ).expect(200);
    expect(await eventsOf(send.id)).toEqual([]);
    const unknown = await resendWebhook("email.delivered", randomUUID());
    expect(unknown.status).toBe(refused.status);
    expect(unknown.body).toEqual(refused.body);

    await resendWebhook("email.delivered", send.messageId).expect(200);
    await resendWebhook("email.delivered", send.messageId).expect(200);
    expect(await eventsOf(send.id)).toMatchObject([
      { type: "delivered", source: "provider" },
    ]);
  }, 15_000);

  it("waits for a message id that is stored a moment later", async () => {
    const send = await createSend(await createContact(), "resend", {
      providerMessageId: null,
    });
    const messageId = randomUUID();
    const webhook = resendWebhook("email.delivered", messageId).then(
      ({ status }) => status,
    );
    await new Promise((resolve) => setTimeout(resolve, 500));
    await db
      .update(recipientSends)
      .set({ providerMessageId: messageId })
      .where(eq(recipientSends.id, send.id));
    expect(await webhook).toBe(200);
    expect(await eventsOf(send.id)).toHaveLength(1);
  });

  it("suppresses after a hard bounce until an admin clears it", async () => {
    const contact = await createContact();
    const send = await createSend(contact);
    await bounce(send.messageId, "Permanent");
    expect(await isSuppressed(contact.id)).toBe(true);
    expect(await eventsOf(send.id)).toMatchObject([
      { type: "bounced", bounceType: "hard" },
    ]);

    const path = `/${workspaceId}/contacts/${contact.id}`;
    await api("patch", path).send({ suppressed: true }).expect(400);
    await api("patch", path).send({ suppressed: false }).expect(200);
    await bounce(send.messageId, "Permanent");
    expect(await isSuppressed(contact.id)).toBe(false);
  });

  it("suppresses on the third soft bounce and starts over when cleared", async () => {
    const contact = await createContact();
    const softBounce = async () => {
      const { messageId } = await createSend(contact);
      await bounce(messageId, "Transient");
      await bounce(messageId, "Transient");
      return isSuppressed(contact.id);
    };
    expect(await softBounce()).toBe(false);
    expect(await softBounce()).toBe(false);
    expect(await softBounce()).toBe(true);

    await api("patch", `/${workspaceId}/contacts/${contact.id}`)
      .send({ suppressed: false })
      .expect(200);
    expect(await softBounce()).toBe(false);
    expect(await softBounce()).toBe(false);
    expect(await softBounce()).toBe(true);
  });

  it("follows the address, not the contact row", async () => {
    const old = await createContact();
    const send = await createSend(old);
    await api("patch", `/${workspaceId}/contacts/${old.id}`)
      .send({ email: `new-${randomUUID()}@example.com` })
      .expect(200);
    const imported = await createContact(old.email);
    await bounce(send.messageId, "Permanent");
    expect(await isSuppressed(old.id)).toBe(false);
    expect(await isSuppressed(imported.id)).toBe(true);
  });

  it("keeps a suppression when the contact is deleted and added again", async () => {
    const contact = await createContact();
    const send = await createSend(contact);
    const softBounced = await createContact();
    await bounce((await createSend(softBounced)).messageId, "Transient");
    await bounce(send.messageId, "Permanent");
    for (const { id } of [contact, softBounced]) {
      await api("delete", `/${workspaceId}/contacts/${id}`).expect(200);
    }

    const again = await createContact(contact.email);
    expect(await isSuppressed(again.id)).toBe(true);
    const softAgain = await createContact(softBounced.email);
    expect(await isSuppressed(softAgain.id)).toBe(false);

    await api("delete", `/${workspaceId}/contacts/${again.id}`).expect(200);
    const list = await api("post", `/${workspaceId}/contact-lists`)
      .send({ name: "Imported" })
      .expect(201);
    const preview = await api(
      "post",
      `/${workspaceId}/contact-lists/${list.body.data.id}/import/preview`,
    )
      .attach("file", Buffer.from(`email\n${contact.email}`), "contacts.csv")
      .expect(201);
    await api(
      "post",
      `/${workspaceId}/contact-imports/${preview.body.data.importId}/execute`,
    )
      .send({ columnMapping: { email: "email" } })
      .expect(201);
    const found = await api(
      "get",
      `/${workspaceId}/contacts?search=${encodeURIComponent(contact.email)}`,
    );
    expect(found.body.data[0].suppressedAt).not.toBeNull();
  });

  it("handles a Mailchimp batch", async () => {
    const [ann, bob] = [await createContact(), await createContact()];
    const first = await createSend(ann, "mailchimp");
    const second = await createSend(bob, "mailchimp");
    const ts = Math.floor(Date.now() / 1000);
    const batch = [
      { event: "delivered", _id: first.messageId, ts },
      { event: "open", _id: first.messageId, ts },
      { event: "open", _id: first.messageId, ts: ts + 1 },
      { event: "spam", _id: first.messageId, ts },
      { event: "soft_bounce", _id: second.messageId, ts },
    ];
    await mailchimpWebhook(batch, "wrong-key").expect(200);
    expect(await eventsOf(first.id)).toEqual([]);

    await mailchimpWebhook(batch).expect(200);
    await mailchimpWebhook(batch).expect(200);
    expect((await eventsOf(first.id)).map(({ type }) => type)).toEqual([
      "complained",
      "delivered",
      "opened",
    ]);
    expect(await eventsOf(second.id)).toHaveLength(1);
    expect(await isSuppressed(ann.id)).toBe(true);
    expect(await isSuppressed(bob.id)).toBe(false);
  });

  it("answers Mailchimp's setup checks and accepts large batches only there", async () => {
    const server = app.getHttpServer();
    await request(server).head("/api/webhooks/mailchimp").expect(200);
    await mailchimpWebhook([], "test-webhook").expect(200);
    const padding = "x".repeat(400_000);
    await mailchimpWebhook([{ event: "send", padding }]).expect(200);
    await resendWebhook("email.sent", "id", { padding }).expect(413);
    await resendWebhook("email.sent", "id").expect(200);
    await request(server)
      .post("/api/webhooks/resend")
      .type("json")
      .send("{")
      .expect(400);
  });

  it("asks the provider to retry when APP_SECRET is missing", async () => {
    const original = process.env.APP_SECRET;
    process.env.APP_SECRET = "";
    try {
      await resendWebhook("email.delivered", randomUUID()).expect(503);
      await visit("/api/t/o/any/any").expect(200);
    } finally {
      process.env.APP_SECRET = original;
    }
  });

  it("ignores events once the send provider is deleted", async () => {
    const send = await createSend(await createContact());
    await db
      .delete(sendProviders)
      .where(eq(sendProviders.id, providerIds.resend));
    await resendWebhook("email.delivered", send.messageId).expect(200);
    expect(await eventsOf(send.id)).toEqual([]);
  });
});
