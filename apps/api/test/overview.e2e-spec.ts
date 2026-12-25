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
  workspaceMembers,
} from "@repo/db";
import request from "supertest";
import { App } from "supertest/types";
import { createE2eApp } from "./helpers/create-e2e-app";

const password = "TestPass1!";
const EMPTY = {
  contacts: { total: 0, active: 0, unsubscribed: 0, suppressed: 0 },
  templates: 0,
  campaigns: 0,
  lists: { total: 0, largest: [] },
};

type Account = { token: string; userId: string; workspaceId: string };

describe("Overview (e2e)", () => {
  let app: INestApplication<App>;
  let owner: Account;
  let other: Account;

  async function signUp(): Promise<Account> {
    const response = await request(app.getHttpServer())
      .post("/api/auth/sign-up")
      .send({
        email: `overview-e2e-${randomUUID()}@example.com`,
        name: "Overview E2E",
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

  const getOverview = (workspaceId: string, token: string) =>
    request(app.getHttpServer())
      .get(`/api/workspaces/${workspaceId}/overview`)
      .set("Authorization", `Bearer ${token}`);

  async function read({ workspaceId, token }: Account) {
    const response = await getOverview(workspaceId, token).expect(200);
    return response.body.data;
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
    const response = await request(app.getHttpServer())
      .post(`/api/workspaces/${workspaceId}/templates`)
      .set("Authorization", `Bearer ${owner.token}`)
      .send({ name: "Welcome" })
      .expect(201);
    const id = response.body.data.id as string;
    if (archivedAt) {
      await db.update(templates).set({ archivedAt }).where(eq(templates.id, id));
    }
    return id;
  }

  beforeAll(async () => {
    app = await createE2eApp();
    owner = await signUp();
    other = await signUp();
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

    await db.insert(workspaceMembers).values({
      workspaceId: owner.workspaceId,
      userId: other.userId,
      role: "member",
    });
    await getOverview(owner.workspaceId, other.token).expect(200);
  });
});
