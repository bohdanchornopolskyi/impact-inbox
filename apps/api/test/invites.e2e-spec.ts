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
