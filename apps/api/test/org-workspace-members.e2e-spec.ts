import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import { App } from "supertest/types";
import { callApi, signUp, type TestUser } from "./helpers/api";
import { createE2eApp } from "./helpers/create-e2e-app";

describe("Organization and workspace member CRUD (e2e)", () => {
  let app: INestApplication<App>;
  let owner: TestUser;
  let invitee: TestUser;
  let limited: TestUser;
  let organizationId: string;
  let workspaceId: string;

  beforeAll(async () => {
    app = await createE2eApp();

    owner = await signUp(app);
    invitee = await signUp(app);
    limited = await signUp(app);
    ({ organizationId, workspaceId } = owner);
  });

  afterAll(async () => {
    await app.close();
  });

  it("adds an existing user as an organization member", async () => {
    const response = await callApi(
      app,
      "post",
      `/organizations/${organizationId}/members`,
      owner.token,
    )
      .send({ email: invitee.email, role: "member" })
      .expect(201);

    expect(response.body).toMatchObject({
      data: {
        status: "member",
        member: {
          userId: invitee.userId,
          role: "member",
          organizationId,
        },
      },
    });

    await callApi(app, "get", `/organizations/${organizationId}`, invitee.token)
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

  it("updates an organization member role", async () => {
    const response = await callApi(
      app,
      "patch",
      `/organizations/${organizationId}/members/${invitee.userId}`,
      owner.token,
    )
      .send({ role: "org_admin" })
      .expect(200);

    expect(response.body).toMatchObject({
      data: {
        userId: invitee.userId,
        role: "org_admin",
      },
    });

    await callApi(app, "get", `/organizations/${organizationId}`, invitee.token)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          data: {
            role: "org_admin",
          },
        });
      });
  });

  it("adds an existing org member to a workspace", async () => {
    const response = await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/members`,
      owner.token,
    )
      .send({ email: invitee.email, role: "member" })
      .expect(201);

    expect(response.body).toMatchObject({
      data: {
        status: "member",
        member: {
          userId: invitee.userId,
          role: "member",
          workspaceId,
        },
      },
    });

    await callApi(app, "get", `/workspaces/${workspaceId}`, invitee.token)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          data: {
            id: workspaceId,
            role: "member",
          },
        });
      });
  });

  it("updates a workspace member role", async () => {
    const response = await callApi(
      app,
      "patch",
      `/workspaces/${workspaceId}/members/${invitee.userId}`,
      owner.token,
    )
      .send({ role: "admin" })
      .expect(200);

    expect(response.body).toMatchObject({
      data: {
        userId: invitee.userId,
        role: "admin",
      },
    });

    await callApi(app, "get", `/workspaces/${workspaceId}`, invitee.token)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          data: {
            role: "admin",
          },
        });
      });
  });

  it("rejects organization member mutations from insufficient roles", async () => {
    await callApi(
      app,
      "post",
      `/organizations/${organizationId}/members`,
      owner.token,
    )
      .send({ email: limited.email, role: "member" })
      .expect(201);

    await callApi(
      app,
      "post",
      `/organizations/${organizationId}/members`,
      limited.token,
    )
      .send({
        email: `e2e-members-other-${randomUUID()}@example.com`,
        role: "member",
      })
      .expect(403);

    await callApi(
      app,
      "patch",
      `/organizations/${organizationId}/members/${invitee.userId}`,
      limited.token,
    )
      .send({ role: "member" })
      .expect(403);

    await callApi(
      app,
      "delete",
      `/organizations/${organizationId}/members/${invitee.userId}`,
      limited.token,
    ).expect(403);
  });

  it("rejects workspace member mutations from insufficient roles", async () => {
    await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/members`,
      owner.token,
    )
      .send({ email: limited.email, role: "member" })
      .expect(201);

    await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/members`,
      limited.token,
    )
      .send({ email: invitee.email, role: "member" })
      .expect(403);

    await callApi(
      app,
      "patch",
      `/workspaces/${workspaceId}/members/${invitee.userId}`,
      limited.token,
    )
      .send({ role: "member" })
      .expect(403);

    await callApi(
      app,
      "delete",
      `/workspaces/${workspaceId}/members/${invitee.userId}`,
      limited.token,
    ).expect(403);
  });

  it("removes a workspace member and denies further workspace access", async () => {
    await callApi(
      app,
      "delete",
      `/workspaces/${workspaceId}/members/${invitee.userId}`,
      owner.token,
    )
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          data: {
            success: true,
          },
        });
      });

    await callApi(
      app,
      "get",
      `/workspaces/${workspaceId}`,
      invitee.token,
    ).expect(403);
  });

  it("removes an organization member and denies further organization access", async () => {
    await callApi(
      app,
      "delete",
      `/organizations/${organizationId}/members/${invitee.userId}`,
      owner.token,
    )
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          data: {
            success: true,
          },
        });
      });

    await callApi(
      app,
      "get",
      `/organizations/${organizationId}`,
      invitee.token,
    ).expect(403);
  });
});
