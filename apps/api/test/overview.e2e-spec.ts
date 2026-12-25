import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import {
  campaigns,
  contactLists,
  contacts,
  db,
  listMembers,
  templates,
} from "@repo/db";
import { type WorkspaceOverviewData } from "@repo/shared";
import { App } from "supertest/types";
import { callApi, dataOf, signUp, type TestUser } from "./helpers/api";
import { createE2eApp } from "./helpers/create-e2e-app";

const EMPTY = {
  contacts: { total: 0, active: 0, unsubscribed: 0, suppressed: 0 },
  templates: 0,
  campaigns: 0,
  lists: { total: 0, largest: [] },
};

describe("Overview (e2e)", () => {
  let app: INestApplication<App>;
  let owner: TestUser;
  let other: TestUser;

  const getOverview = (workspaceId: string, token: string) =>
    callApi(app, "get", `/workspaces/${workspaceId}/overview`, token);

  async function read({ workspaceId, token }: TestUser) {
    const response = await getOverview(workspaceId, token).expect(200);
    return dataOf<WorkspaceOverviewData>(response);
  }

  async function addContacts(
    workspaceId: string,
    amount: number,
    values: Partial<typeof contacts.$inferInsert> = {},
  ) {
    const rows = Array.from({ length: amount }, () => ({
      workspaceId,
      email: `${randomUUID()}@example.com`,
      ...values,
    }));
    return db.insert(contacts).values(rows).returning({ id: contacts.id });
  }

  async function addList(
    workspaceId: string,
    name: string,
    members: { id: string }[],
  ) {
    const [list] = await db
      .insert(contactLists)
      .values({ workspaceId, name })
      .returning();
    if (members.length > 0) {
      await db
        .insert(listMembers)
        .values(members.map(({ id }) => ({ listId: list!.id, contactId: id })));
    }
    return { id: list!.id, name, memberCount: members.length };
  }

  async function addTemplate(workspaceId: string, archivedAt?: Date) {
    const response = await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/templates`,
      owner.token,
    )
      .send({ name: "Welcome" })
      .expect(201);
    const id = dataOf(response).id;
    if (archivedAt) {
      await db
        .update(templates)
        .set({ archivedAt })
        .where(eq(templates.id, id));
    }
    return id;
  }

  beforeAll(async () => {
    app = await createE2eApp();
    owner = await signUp(app);
    other = await signUp(app);
  });

  afterAll(() => app.close());

  it("returns zeros for a new workspace", async () => {
    expect(await read(owner)).toEqual(EMPTY);
  });

  it("counts everything in the workspace and nothing from another one", async () => {
    const { workspaceId } = owner;
    const date = new Date();
    const active = await addContacts(workspaceId, 120);
    await addContacts(workspaceId, 3, { globalUnsubscribedAt: date });
    await addContacts(workspaceId, 1, { suppressedAt: date });
    await addContacts(workspaceId, 1, {
      suppressedAt: date,
      globalUnsubscribedAt: date,
    });

    await addList(workspaceId, "Empty", []);
    const small = await addList(workspaceId, "Small", active.slice(0, 1));
    const medium = await addList(workspaceId, "Medium", active.slice(0, 2));
    const large = await addList(workspaceId, "Large", active.slice(0, 5));
    const huge = await addList(workspaceId, "Huge", active);

    const templateId = await addTemplate(workspaceId);
    await addTemplate(workspaceId, date);
    await db.insert(campaigns).values([
      { workspaceId, templateId, name: "Spring" },
      { workspaceId, templateId, name: "Summer", status: "sent" },
    ]);

    expect(await read(owner)).toEqual({
      contacts: { total: 125, active: 120, unsubscribed: 3, suppressed: 2 },
      templates: 1,
      campaigns: 2,
      lists: { total: 5, largest: [huge, large, medium, small] },
    });
    expect(await read(other)).toEqual(EMPTY);
  });

  it("is open to every member and closed to everyone else", async () => {
    await getOverview(owner.workspaceId, other.token).expect(403);

    await callApi(
      app,
      "post",
      `/workspaces/${owner.workspaceId}/members`,
      owner.token,
    )
      .send({ email: other.email })
      .expect(201);
    await getOverview(owner.workspaceId, other.token).expect(200);
  });
});
