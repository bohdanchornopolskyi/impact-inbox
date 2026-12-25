import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import {
  contactImports,
  contacts,
  db,
  listConfirmTokens,
  listMembers,
} from "@repo/db";
import request from "supertest";
import { App } from "supertest/types";
import {
  CONTACT_IMPORT_SYNC_ROW_CAP,
  type ContactData,
  type ContactDetailData,
  type ContactImportJobData,
  type ContactListData,
  type ImportPreviewResponseData,
  type ListMemberData,
} from "@repo/shared";
import { callApi, dataOf, signUp } from "./helpers/api";
import { createE2eApp } from "./helpers/create-e2e-app";

describe("Contacts (e2e)", () => {
  let app: INestApplication<App>;
  let authToken: string;
  let userId: string;
  let workspaceId: string;

  const call = (method: "get" | "post" | "patch" | "delete", path: string) =>
    callApi(app, method, `/workspaces/${workspaceId}${path}`, authToken);

  beforeAll(async () => {
    app = await createE2eApp();

    ({ token: authToken, userId, workspaceId } = await signUp(app));
  });

  afterAll(async () => {
    await app.close();
  });

  it("creates list, contact, and confirms double opt-in", async () => {
    const listResponse = await call("post", "/contact-lists")
      .send({ name: "Newsletter", doubleOptInEnabled: true })
      .expect(201);

    const listId = dataOf<ContactListData>(listResponse).id;

    const memberResponse = await call(
      "post",
      `/contact-lists/${listId}/members`,
    )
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

    const membersResponse = await call(
      "get",
      `/contact-lists/${listId}/members`,
    ).expect(200);

    expect(dataOf<ListMemberData[]>(membersResponse)[0]!.status).toBe(
      "subscribed",
    );
  });

  it("imports contacts via preview and execute", async () => {
    const listResponse = await call("post", "/contact-lists")
      .send({ name: "Import list" })
      .expect(201);

    const listId = dataOf<ContactListData>(listResponse).id;
    const csv =
      "email,firstName\nimport1@example.com,Ada\nimport2@example.com,Grace";

    const previewResponse = await call(
      "post",
      `/contact-lists/${listId}/import/preview`,
    )
      .attach("file", Buffer.from(csv), "contacts.csv")
      .expect(201);

    const importId =
      dataOf<ImportPreviewResponseData>(previewResponse).importId;

    const executeResponse = await call(
      "post",
      `/contact-imports/${importId}/execute`,
    )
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

  describe("with an import over the row limit", () => {
    const rowCount = CONTACT_IMPORT_SYNC_ROW_CAP + 5;
    const buildRows = (tag: string, amount: number) =>
      Array.from({ length: amount }, (_, index) => ({
        email: `row-${index}-${tag}@example.com`,
      }));
    const createList = async () =>
      dataOf(
        await call("post", "/contact-lists")
          .send({ name: "Large import", doubleOptInEnabled: true })
          .expect(201),
      ).id;

    async function waitForImport(importId: string) {
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const job = dataOf<ContactImportJobData>(
          await call("get", `/contact-imports/${importId}`).expect(200),
        );
        if (job.status !== "processing") {
          return job;
        }
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      throw new Error("The import didn't finish");
    }

    it("imports in the background, and only once", async () => {
      const listId = await createList();
      const csv = [
        "email",
        ...buildRows(randomUUID(), rowCount).map(({ email }) => email),
      ].join("\n");
      const { importId, suggestedMapping } = dataOf<ImportPreviewResponseData>(
        await call("post", `/contact-lists/${listId}/import/preview`)
          .attach("file", Buffer.from(csv), "contacts.csv")
          .expect(201),
      );

      const responses = await Promise.all(
        [1, 2].map(() =>
          call("post", `/contact-imports/${importId}/execute`).send({
            columnMapping: suggestedMapping,
          }),
        ),
      );
      expect(responses.map(({ status }) => status).sort()).toEqual([201, 400]);
      expect(await waitForImport(importId)).toMatchObject({
        status: "completed",
        processedCount: rowCount,
        createdCount: rowCount,
        errors: [],
      });
    }, 30_000);

    it("finishes an interrupted import without repeating contacts or emails", async () => {
      const listId = await createList();
      const rows = buildRows(randomUUID(), 60);
      for (const { email } of rows.slice(0, 55)) {
        await call("post", `/contact-lists/${listId}/members`)
          .send({ email })
          .expect(201);
      }
      const readTokens = () =>
        db
          .select({ email: contacts.email, token: listConfirmTokens.token })
          .from(listConfirmTokens)
          .innerJoin(
            listMembers,
            eq(listConfirmTokens.listMemberId, listMembers.id),
          )
          .innerJoin(contacts, eq(listMembers.contactId, contacts.id))
          .where(eq(listMembers.listId, listId));
      const before = await readTokens();
      expect(before).toHaveLength(55);

      const [job] = await db
        .insert(contactImports)
        .values({
          workspaceId,
          listId,
          createdByUserId: userId,
          status: "processing",
          columnMapping: { email: "email" },
          parsedRows: rows,
          processedCount: 49,
          createdCount: 49,
          errorLog: [{ row: 3, message: "Missing email" }],
          updatedAt: new Date(0),
        })
        .returning();
      const restarted = await createE2eApp();
      try {
        expect(await waitForImport(job!.id)).toMatchObject({
          status: "completed",
          processedCount: 59,
          createdCount: 54,
          updatedCount: 5,
          errors: [{ row: 3, message: "Missing email" }],
        });
      } finally {
        await restarted.close();
      }

      const after = await readTokens();
      expect(after).toHaveLength(60);
      expect(after).toEqual(expect.arrayContaining(before));
    }, 30_000);
  });

  it("pages contacts and list members newest first, without gaps or repeats", async () => {
    const tag = randomUUID();
    const [first, second, third] = [1, 2, 3].map(
      (n) => `page-${n}-${tag}@example.com`,
    );

    const listId = dataOf<ContactListData>(
      await call("post", "/contact-lists")
        .send({ name: "Paged list" })
        .expect(201),
    ).id;
    for (const email of [first, second, third]) {
      await call("post", `/contact-lists/${listId}/members`)
        .send({ email })
        .expect(201);
    }

    for (const path of [
      `/contacts?search=${tag}&`,
      `/contact-lists/${listId}/members?`,
    ]) {
      const pages: string[][] = [];
      for (const offset of [0, 2, 4]) {
        const response = await call(
          "get",
          `${path}limit=2&offset=${offset}`,
        ).expect(200);
        pages.push(dataOf<ContactData[]>(response).map(({ email }) => email));
      }
      expect(pages).toEqual([[third, second], [first], []]);
      await call("get", `${path}offset=-1`).expect(400);
    }
  });

  it("renames and deletes a list, and keeps its contacts", async () => {
    const lists = "/contact-lists";

    const listId = dataOf<ContactListData>(
      await call("post", lists).send({ name: "Old name" }).expect(201),
    ).id;
    const { contactId } = dataOf<ListMemberData>(
      await call("post", `${lists}/${listId}/members`)
        .send({ email: `kept-${randomUUID()}@example.com` })
        .expect(201),
    );

    await call("patch", `${lists}/${listId}`).send({ name: "   " }).expect(400);
    const renamed = await call("patch", `${lists}/${listId}`)
      .send({ name: " New name " })
      .expect(200);
    expect(dataOf<ContactListData>(renamed)).toMatchObject({
      name: "New name",
      memberCount: 1,
    });

    await call("delete", `${lists}/${listId}`).expect(200);
    await call("get", `${lists}/${listId}`).expect(404);

    const contact = await call("get", `/contacts/${contactId}`).expect(200);
    expect(dataOf<ContactDetailData>(contact).listMemberships).toEqual([]);

    await call("delete", `/contacts/${contactId}`).expect(200);
    await call("get", `/contacts/${contactId}`).expect(404);
    await call("get", "/contacts/not-a-uuid").expect(400);
  });

  it("doesn't resubscribe or email someone who opted out", async () => {
    const listId = dataOf<ContactListData>(
      await call("post", "/contact-lists")
        .send({ name: "Opted out", doubleOptInEnabled: true })
        .expect(201),
    ).id;
    const members = `/contact-lists/${listId}/members`;
    const { contactId } = dataOf<ListMemberData>(
      await call("post", members)
        .send({ email: `opted-out-${randomUUID()}@example.com` })
        .expect(201),
    );

    await call("patch", `${members}/${contactId}`)
      .send({ status: "subscribed" })
      .expect(400);
    await call("post", `${members}/${contactId}/resend-confirm`).expect(201);

    await call("patch", `/contacts/${contactId}`)
      .send({ globalUnsubscribed: true })
      .expect(200);
    await call("post", `${members}/${contactId}/resend-confirm`).expect(403);
  });

  it("doesn't email a suppressed contact", async () => {
    const listId = dataOf(
      await call("post", "/contact-lists")
        .send({ name: "Suppressed", doubleOptInEnabled: true })
        .expect(201),
    ).id;
    const members = `/contact-lists/${listId}/members`;
    const { contactId } = dataOf<ListMemberData>(
      await call("post", members)
        .send({ email: `suppressed-${randomUUID()}@example.com` })
        .expect(201),
    );
    await db
      .update(contacts)
      .set({ suppressedAt: new Date() })
      .where(eq(contacts.id, contactId));

    await call("post", `${members}/${contactId}/resend-confirm`).expect(403);
  });
});
