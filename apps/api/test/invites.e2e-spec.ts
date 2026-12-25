import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db, invites } from "@repo/db";
import { type InviteAcceptResultData, type InviteData } from "@repo/shared";
import request from "supertest";
import { App } from "supertest/types";
import {
  callApi,
  dataOf,
  signUp,
  TEST_PASSWORD,
  type TestUser,
} from "./helpers/api";
import { createE2eApp } from "./helpers/create-e2e-app";

describe("Invite unknown email accept flow (e2e)", () => {
  let app: INestApplication<App>;
  let owner: TestUser;
  let organizationId: string;
  let workspaceId: string;

  beforeAll(async () => {
    app = await createE2eApp();
    owner = await signUp(app);
    ({ organizationId, workspaceId } = owner);
  });

  afterAll(async () => {
    await app.close();
  });

  it("invites an unknown email, accepts, and grants workspace access", async () => {
    const unknownEmail = `e2e-invite-unknown-${randomUUID()}@example.com`;

    const inviteResponse = await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/members`,
      owner.token,
    )
      .send({ email: unknownEmail, role: "member" })
      .expect(201);

    expect(inviteResponse.body).toMatchObject({
      data: {
        status: "pending_invite",
        invite: { email: unknownEmail, workspaceId },
      },
    });

    const listResponse = await callApi(
      app,
      "get",
      `/workspaces/${workspaceId}/invites`,
      owner.token,
    ).expect(200);

    expect(
      dataOf<InviteData[]>(listResponse).some(
        (invite) => invite.email === unknownEmail,
      ),
    ).toBe(true);

    const [inviteRow] = await db
      .select({ token: invites.token })
      .from(invites)
      .where(eq(invites.email, unknownEmail));

    expect(inviteRow?.token).toBeDefined();

    const previewResponse = await request(app.getHttpServer())
      .get(`/api/invites/preview?token=${inviteRow!.token}`)
      .expect(200);

    expect(dataOf(previewResponse)).toMatchObject({
      email: unknownEmail,
      expired: false,
      accepted: false,
    });

    const acceptResponse = await request(app.getHttpServer())
      .post("/api/invites/accept")
      .send({
        token: inviteRow!.token,
        name: "Invitee User",
        password: TEST_PASSWORD,
        confirmPassword: TEST_PASSWORD,
      })
      .expect(201);

    const accepted = dataOf<InviteAcceptResultData>(acceptResponse);
    expect(accepted.success).toBe(true);
    expect(accepted.token).toBeDefined();

    const inviteeToken = accepted.token!;

    await callApi(app, "get", `/workspaces/${workspaceId}`, inviteeToken)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          data: {
            id: workspaceId,
            role: "member",
          },
        });
      });

    await callApi(app, "get", `/organizations/${organizationId}`, inviteeToken)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          data: {
            id: organizationId,
            role: "member",
          },
        });
      });
  });

  describe("when someone is invited twice", () => {
    const invite = (path: string, email: string, role: string) =>
      callApi(app, "post", `${path}/members`, owner.token).send({
        email,
        role,
      });
    const inviteData = ({ body }: { body: unknown }) =>
      dataOf<{ invite: InviteData }>({ body }).invite;
    const organization = () => `/organizations/${organizationId}`;
    const workspace = () => `/workspaces/${workspaceId}`;
    let email: string;

    beforeEach(() => {
      email = `e2e-invite-twice-${randomUUID()}@example.com`;
    });

    it.each([
      ["organization first", true],
      ["workspace first", false],
    ])("keeps the role and the workspace, %s", async (_case, orgFirst) => {
      const toOrganization = () =>
        invite(organization(), email, "org_admin").expect(201);
      const toWorkspace = () => invite(workspace(), email, "admin").expect(201);
      if (orgFirst) {
        await toOrganization();
      }
      await toWorkspace();
      if (!orgFirst) {
        await toOrganization();
      }

      const listed = await callApi(
        app,
        "get",
        `${organization()}/invites`,
        owner.token,
      );
      expect(dataOf<InviteData[]>(listed)).toContainEqual(
        expect.objectContaining({ email, organizationRole: "org_admin" }),
      );

      const [row] = await db
        .select({ token: invites.token })
        .from(invites)
        .where(eq(invites.email, email));
      const accepted = await request(app.getHttpServer())
        .post("/api/invites/accept")
        .send({
          token: row!.token,
          name: "Invited twice",
          password: TEST_PASSWORD,
          confirmPassword: TEST_PASSWORD,
        })
        .expect(201);
      const { token } = dataOf<InviteAcceptResultData>(accepted);
      for (const [path, role] of [
        [organization(), "org_admin"],
        [workspace(), "admin"],
      ] as const) {
        const response = await callApi(app, "get", path, token!).expect(200);
        expect(dataOf<{ role: string }>(response).role).toBe(role);
      }
    });

    it("refuses a second workspace instead of dropping the first", async () => {
      const second = dataOf(
        await callApi(app, "post", "/workspaces", owner.token)
          .send({ organizationId, name: "Second" })
          .expect(201),
      ).id;
      await invite(workspace(), email, "admin").expect(201);
      await invite(`/workspaces/${second}`, email, "member").expect(409);

      const again = await invite(workspace(), email, "member").expect(201);
      expect(inviteData(again)).toMatchObject({
        workspaceId,
        workspaceRole: "member",
      });

      await db
        .update(invites)
        .set({ expiresAt: new Date(0) })
        .where(eq(invites.email, email));
      const replaced = await invite(
        `/workspaces/${second}`,
        email,
        "member",
      ).expect(201);
      expect(inviteData(replaced).workspaceId).toBe(second);
    });
  });

  it.each(["a new account", "a session"])(
    "accepts an invite once with %s when requests arrive together",
    async (kind) => {
      const invitee = kind === "a session" ? await signUp(app) : undefined;
      const [invite] = await db
        .insert(invites)
        .values({
          email:
            invitee?.email ?? `e2e-invite-race-${randomUUID()}@example.com`,
          organizationId,
          workspaceId,
          workspaceRole: "member",
          invitedByUserId: owner.userId,
          expiresAt: new Date(Date.now() + 60_000),
        })
        .returning();

      const statuses = await Promise.all(
        Array.from({ length: 5 }, async () => {
          const { status } = await (invitee
            ? callApi(app, "post", "/invites/accept", invitee.token).send({
                token: invite!.token,
              })
            : request(app.getHttpServer()).post("/api/invites/accept").send({
                token: invite!.token,
                name: "Invited",
                password: TEST_PASSWORD,
                confirmPassword: TEST_PASSWORD,
              }));
          return status;
        }),
      );
      expect(statuses.filter((status) => status === 201)).toHaveLength(1);
      expect(statuses.filter((status) => status >= 500)).toEqual([]);
    },
  );

  it("revokes an invite and blocks accept", async () => {
    const unknownEmail = `e2e-invite-revoked-${randomUUID()}@example.com`;

    const inviteResponse = await callApi(
      app,
      "post",
      `/organizations/${organizationId}/members`,
      owner.token,
    )
      .send({ email: unknownEmail, role: "member" })
      .expect(201);

    const inviteId = dataOf<{ invite: InviteData }>(inviteResponse).invite.id;

    await callApi(
      app,
      "delete",
      `/organizations/${organizationId}/invites/${inviteId}`,
      owner.token,
    ).expect(200);

    const [inviteRow] = await db
      .select({ token: invites.token })
      .from(invites)
      .where(eq(invites.id, inviteId));

    await request(app.getHttpServer())
      .post("/api/invites/accept")
      .send({
        token: inviteRow!.token,
        name: "Revoked User",
        password: TEST_PASSWORD,
        confirmPassword: TEST_PASSWORD,
      })
      .expect(400);
  });
});
