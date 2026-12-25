import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db, listConfirmTokens, listMembers } from "@repo/db";
import request, { type Response } from "supertest";
import { App } from "supertest/types";
import type {
  ContactData,
  ContactDetailData,
  ContactImportJobData,
  ContactListData,
  ImportPreviewResponseData,
  ListMemberData,
} from "@repo/shared";
import { createE2eApp } from "./helpers/create-e2e-app";

const testPassword = "TestPass1!";

function dataOf<T>(response: Response): T {
  return (response.body as { data: T }).data;
}

describe("Contacts (e2e)", () => {
  let app: INestApplication<App>;
  let authToken: string;
  let workspaceId: string;

  beforeAll(async () => {
    app = await createE2eApp();

    const email = `contacts-e2e-${randomUUID()}@example.com`;

    const signUpResponse = await request(app.getHttpServer())
      .post("/api/auth/sign-up")
      .send({
        email,
        name: "Contacts E2E",
        password: testPassword,
        confirmPassword: testPassword,
      })
      .expect(201);

    authToken = dataOf<{ token: string }>(signUpResponse).token;

    const workspacesResponse = await request(app.getHttpServer())
      .get("/api/workspaces")
      .set("Authorization", `Bearer ${authToken}`)
      .expect(200);

    workspaceId = dataOf<{ id: string }[]>(workspacesResponse)[0]!.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it("creates list, contact, and confirms double opt-in", async () => {
    const listResponse = await request(app.getHttpServer())
      .post(`/api/workspaces/${workspaceId}/contact-lists`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({ name: "Newsletter", doubleOptInEnabled: true })
      .expect(201);

    const listId = dataOf<ContactListData>(listResponse).id;

    const memberResponse = await request(app.getHttpServer())
      .post(`/api/workspaces/${workspaceId}/contact-lists/${listId}/members`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        email: `subscriber-${randomUUID()}@example.com`,
        firstName: "Pat",
      })
      .expect(201);

    expect(dataOf<ListMemberData>(memberResponse).status).toBe("pending");

    const contactId = dataOf<ListMemberData>(memberResponse).contactId;

    const [membership] = await db
      .select({ id: listMembers.id })
      .from(listMembers)
      .where(eq(listMembers.contactId, contactId));

    const [tokenRow] = await db
      .select({ token: listConfirmTokens.token })
      .from(listConfirmTokens)
      .where(eq(listConfirmTokens.listMemberId, membership!.id));

    const confirmations = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app.getHttpServer())
          .post("/api/list-confirm/accept")
          .send({ token: tokenRow!.token }),
      ),
    );
    expect(confirmations.map(({ status }) => status).sort()).toEqual([
      201, 400, 400, 400, 400,
    ]);

    const membersResponse = await request(app.getHttpServer())
      .get(`/api/workspaces/${workspaceId}/contact-lists/${listId}/members`)
      .set("Authorization", `Bearer ${authToken}`)
      .expect(200);

    expect(dataOf<ListMemberData[]>(membersResponse)[0]!.status).toBe(
      "subscribed",
    );
  });

  it("imports contacts via preview and execute", async () => {
    const listResponse = await request(app.getHttpServer())
      .post(`/api/workspaces/${workspaceId}/contact-lists`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({ name: "Import list" })
      .expect(201);

    const listId = dataOf<ContactListData>(listResponse).id;
    const csv =
      "email,firstName\nimport1@example.com,Ada\nimport2@example.com,Grace";

    const previewResponse = await request(app.getHttpServer())
      .post(
        `/api/workspaces/${workspaceId}/contact-lists/${listId}/import/preview`,
      )
      .set("Authorization", `Bearer ${authToken}`)
      .attach("file", Buffer.from(csv), "contacts.csv")
      .expect(201);

    const importId =
      dataOf<ImportPreviewResponseData>(previewResponse).importId;

    const executeResponse = await request(app.getHttpServer())
      .post(
        `/api/workspaces/${workspaceId}/contact-imports/${importId}/execute`,
      )
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        columnMapping:
          dataOf<ImportPreviewResponseData>(previewResponse).suggestedMapping,
      })
      .expect(201);

    expect(dataOf<ContactImportJobData>(executeResponse).status).toBe(
      "completed",
    );
    expect(dataOf<ContactImportJobData>(executeResponse).processedCount).toBe(
      2,
    );
  });

  it("pages contacts and list members without gaps or repeats", async () => {
    const api = request(app.getHttpServer());
    const auth = { Authorization: `Bearer ${authToken}` };
    const base = `/api/workspaces/${workspaceId}`;
    const tag = randomUUID();
    const emails = [1, 2, 3].map((n) => `page-${n}-${tag}@example.com`);

    const listId = dataOf<ContactListData>(
      await api
        .post(`${base}/contact-lists`)
        .set(auth)
        .send({ name: "Paged list" })
        .expect(201),
    ).id;
    for (const email of emails) {
      await api
        .post(`${base}/contact-lists/${listId}/members`)
        .set(auth)
        .send({ email })
        .expect(201);
    }

    for (const path of [
      `${base}/contacts?search=${tag}&`,
      `${base}/contact-lists/${listId}/members?`,
    ]) {
      const pages: string[][] = [];
      for (const offset of [0, 2, 4]) {
        const response = await api
          .get(`${path}limit=2&offset=${offset}`)
          .set(auth)
          .expect(200);
        pages.push(dataOf<ContactData[]>(response).map(({ email }) => email));
      }
      expect(pages).toEqual([emails.slice(0, 2), emails.slice(2), []]);
      await api.get(`${path}offset=-1`).set(auth).expect(400);
    }
  });

  it("renames and deletes a list, and keeps its contacts", async () => {
    const api = request(app.getHttpServer());
    const auth = { Authorization: `Bearer ${authToken}` };
    const lists = `/api/workspaces/${workspaceId}/contact-lists`;
    const contacts = `/api/workspaces/${workspaceId}/contacts`;

    const listId = dataOf<ContactListData>(
      await api.post(lists).set(auth).send({ name: "Old name" }).expect(201),
    ).id;
    const { contactId } = dataOf<ListMemberData>(
      await api
        .post(`${lists}/${listId}/members`)
        .set(auth)
        .send({ email: `kept-${randomUUID()}@example.com` })
        .expect(201),
    );

    await api
      .patch(`${lists}/${listId}`)
      .set(auth)
      .send({ name: "   " })
      .expect(400);
    const renamed = await api
      .patch(`${lists}/${listId}`)
      .set(auth)
      .send({ name: " New name " })
      .expect(200);
    expect(dataOf<ContactListData>(renamed)).toMatchObject({
      name: "New name",
      memberCount: 1,
    });

    await api.delete(`${lists}/${listId}`).set(auth).expect(200);
    await api.get(`${lists}/${listId}`).set(auth).expect(404);

    const contact = await api
      .get(`${contacts}/${contactId}`)
      .set(auth)
      .expect(200);
    expect(dataOf<ContactDetailData>(contact).listMemberships).toEqual([]);

    await api.delete(`${contacts}/${contactId}`).set(auth).expect(200);
    await api.get(`${contacts}/${contactId}`).set(auth).expect(404);
    await api.get(`${contacts}/not-a-uuid`).set(auth).expect(400);
  });

  it("doesn't resubscribe or email someone who opted out", async () => {
    const api = request(app.getHttpServer());
    const auth = { Authorization: `Bearer ${authToken}` };
    const base = `/api/workspaces/${workspaceId}`;

    const listId = dataOf<ContactListData>(
      await api
        .post(`${base}/contact-lists`)
        .set(auth)
        .send({ name: "Opted out", doubleOptInEnabled: true })
        .expect(201),
    ).id;
    const members = `${base}/contact-lists/${listId}/members`;
    const { contactId } = dataOf<ListMemberData>(
      await api
        .post(members)
        .set(auth)
        .send({ email: `opted-out-${randomUUID()}@example.com` })
        .expect(201),
    );

    await api
      .patch(`${members}/${contactId}`)
      .set(auth)
      .send({ status: "subscribed" })
      .expect(400);
    await api
      .post(`${members}/${contactId}/resend-confirm`)
      .set(auth)
      .expect(201);

    await api
      .patch(`${base}/contacts/${contactId}`)
      .set(auth)
      .send({ globalUnsubscribed: true })
      .expect(200);
    await api
      .post(`${members}/${contactId}/resend-confirm`)
      .set(auth)
      .expect(403);
  });
});
