import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import { and, eq } from "drizzle-orm";
import {
  campaigns,
  contacts,
  db,
  listMembers,
  recipientSends,
  templates,
} from "@repo/db";
import {
  type ImportPreviewResponseData,
  type ListMemberData,
} from "@repo/shared";
import request from "supertest";
import { App } from "supertest/types";
import { callApi, dataOf, signUp } from "./helpers/api";
import { createE2eApp } from "./helpers/create-e2e-app";

describe("Unsubscribe (e2e)", () => {
  let app: INestApplication<App>;
  let authToken: string;
  let workspaceId: string;

  beforeAll(async () => {
    app = await createE2eApp();
    ({ token: authToken, workspaceId } = await signUp(app));
  });

  afterAll(async () => {
    await app.close();
  });

  function post(path: string, body: object) {
    return callApi(app, "post", `/workspaces/${workspaceId}${path}`, authToken)
      .send(body)
      .expect(201);
  }

  function remove(path: string) {
    return callApi(
      app,
      "delete",
      `/workspaces/${workspaceId}${path}`,
      authToken,
    ).expect(200);
  }

  async function createSend() {
    const email = `reader-${randomUUID()}@example.com`;
    const list = await post("/contact-lists", { name: "News" });
    const listId = dataOf(list).id;
    const member = await post(`/contact-lists/${listId}/members`, { email });
    const contactId = dataOf<ListMemberData>(member).contactId;

    const [template] = await db
      .insert(templates)
      .values({ workspaceId, name: "Template", content: {} as never })
      .returning();
    const [campaign] = await db
      .insert(campaigns)
      .values({
        workspaceId,
        name: "Campaign",
        templateId: template!.id,
        listId,
        status: "sent",
      })
      .returning();
    const token = randomUUID();
    await db.insert(recipientSends).values({
      campaignId: campaign!.id,
      contactId,
      email,
      unsubscribeToken: token,
      status: "sent",
    });

    return { email, listId, contactId, token };
  }

  function preview(token: string) {
    return request(app.getHttpServer()).get(
      `/api/unsubscribe/preview?token=${token}`,
    );
  }

  function unsubscribe(body: object) {
    return request(app.getHttpServer()).post("/api/unsubscribe").send(body);
  }

  function oneClick(token: string) {
    return request(app.getHttpServer())
      .post(`/api/unsubscribe/one-click/${token}`)
      .type("form")
      .send("List-Unsubscribe=One-Click");
  }

  async function findMembership(listId: string, contactId: string) {
    const [membership] = await db
      .select()
      .from(listMembers)
      .where(
        and(
          eq(listMembers.listId, listId),
          eq(listMembers.contactId, contactId),
        ),
      );
    return membership;
  }

  async function findSend(token: string) {
    const [send] = await db
      .select()
      .from(recipientSends)
      .where(eq(recipientSends.unsubscribeToken, token));
    return send!;
  }

  async function importEmail(listId: string, email: string) {
    const previewResponse = await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/contact-lists/${listId}/import/preview`,
      authToken,
    )
      .attach("file", Buffer.from(`email\n${email}`), "contacts.csv")
      .expect(201);
    const { importId, suggestedMapping } =
      dataOf<ImportPreviewResponseData>(previewResponse);
    const result = await post(`/contact-imports/${importId}/execute`, {
      columnMapping: suggestedMapping,
    });
    expect(result.body).toMatchObject({ data: { processedCount: 1 } });

    const [contact] = await db
      .select()
      .from(contacts)
      .where(
        and(eq(contacts.workspaceId, workspaceId), eq(contacts.email, email)),
      );
    return {
      contact: contact!,
      membership: await findMembership(listId, contact!.id),
    };
  }

  it("previews without unsubscribing", async () => {
    const { listId, contactId, token, email } = await createSend();

    const response = await preview(token).expect(200);
    expect(dataOf(response)).toMatchObject({
      listName: "News",
      listUnsubscribed: false,
      globalUnsubscribed: false,
    });
    expect(JSON.stringify(response.body)).not.toContain(email);
    expect((await findMembership(listId, contactId))?.status).toBe(
      "subscribed",
    );
  });

  it("unsubscribes with one click, and keeps the first dates", async () => {
    const { listId, contactId, token } = await createSend();

    await oneClick(token).expect(200);
    const membership = await findMembership(listId, contactId);
    const send = await findSend(token);
    expect(membership?.status).toBe("unsubscribed");
    expect(membership?.unsubscribedAt).not.toBeNull();
    expect(send.unsubscribedAt).not.toBeNull();

    await oneClick(token).expect(200);
    await unsubscribe({ token, list: true }).expect(200);
    expect(await findMembership(listId, contactId)).toEqual(membership);
    expect((await findSend(token)).unsubscribedAt).toEqual(send.unsubscribedAt);
  });

  it("stops all email from the workspace", async () => {
    const { contactId, token } = await createSend();

    const response = await unsubscribe({ token, global: true }).expect(200);
    expect(dataOf(response)).toMatchObject({
      listUnsubscribed: false,
      globalUnsubscribed: true,
    });
    const [contact] = await db
      .select()
      .from(contacts)
      .where(eq(contacts.id, contactId));
    expect(contact?.globalUnsubscribedAt).not.toBeNull();
  });

  it("keeps a removed member unsubscribed after an import", async () => {
    const { listId, contactId, token, email } = await createSend();
    await oneClick(token).expect(200);
    await remove(`/contact-lists/${listId}/members/${contactId}`);

    const { contact, membership } = await importEmail(listId, email);
    expect(contact.globalUnsubscribedAt).toBeNull();
    expect(membership?.status).toBe("unsubscribed");
  });

  it("keeps a deleted contact unsubscribed after an import", async () => {
    const { listId, contactId, token, email } = await createSend();
    await remove(`/contacts/${contactId}`);
    const response = await unsubscribe({ token, global: true }).expect(200);
    expect(dataOf(response)).toMatchObject({ globalUnsubscribed: true });

    const { contact, membership } = await importEmail(listId, email);
    expect(contact.globalUnsubscribedAt).not.toBeNull();
    expect(membership?.status).toBe("unsubscribed");
  });

  it("finds a contact that was deleted and added again", async () => {
    const { listId, contactId, token, email } = await createSend();
    await remove(`/contacts/${contactId}`);
    const { contact } = await importEmail(listId, email);

    await oneClick(token).expect(200);
    expect((await findMembership(listId, contact.id))?.status).toBe(
      "unsubscribed",
    );
  });

  it("records the opt-out for someone removed from the list", async () => {
    const { listId, contactId, token } = await createSend();
    await remove(`/contact-lists/${listId}/members/${contactId}`);

    await oneClick(token).expect(200);
    expect((await findMembership(listId, contactId))?.status).toBe(
      "unsubscribed",
    );
  });

  it("offers only the global opt-out when the list was deleted", async () => {
    const { listId, token } = await createSend();
    await remove(`/contact-lists/${listId}`);

    const response = await preview(token).expect(200);
    expect(dataOf(response)).toMatchObject({ listName: null });
    await oneClick(token).expect(200);
    await unsubscribe({ token, global: true }).expect(200);
  });

  it("rejects unknown tokens and answers the test token", async () => {
    const unknown = randomUUID();
    await preview(unknown).expect(404);
    await oneClick(unknown).expect(404);
    await unsubscribe({ token: unknown, list: true }).expect(404);

    await preview("test").expect(200);
    await oneClick("test").expect(200);
  });
});
