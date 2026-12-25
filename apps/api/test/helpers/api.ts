import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import {
  type ApiSuccess,
  type AuthTokenData,
  type SendProviderData,
  type TemplateData,
  type UserProfileData,
  type WorkspaceListItemData,
} from "@repo/shared";
import request, { type Response } from "supertest";
import { App } from "supertest/types";

export type ApiMethod = "get" | "post" | "patch" | "delete";

export const TEST_PASSWORD = "TestPass1!";

/** Supertest types every body as `any`. Pass the shared type of the route. */
export function dataOf<T = { id: string }>({
  body,
}: Pick<Response, "body">): T {
  return (body as ApiSuccess<T>).data;
}

/** Calls a route under `/api` as the user the token belongs to. */
export function callApi(
  app: INestApplication<App>,
  method: ApiMethod,
  path: string,
  token: string,
) {
  return request(app.getHttpServer())
    [method](`/api${path}`)
    .set("Authorization", `Bearer ${token}`);
}

/** Creates a user with the default organization and workspace. */
export async function signUp(app: INestApplication<App>, name = "E2E User") {
  const email = `e2e-${randomUUID()}@example.com`;
  const response = await request(app.getHttpServer())
    .post("/api/auth/sign-up")
    .send({
      email,
      name,
      password: TEST_PASSWORD,
      confirmPassword: TEST_PASSWORD,
    })
    .expect(201);
  const { token } = dataOf<AuthTokenData>(response);
  const me = await callApi(app, "get", "/users/me", token).expect(200);
  const workspaces = await callApi(app, "get", "/workspaces", token).expect(
    200,
  );
  const [workspace] = dataOf<WorkspaceListItemData[]>(workspaces);
  return {
    email,
    token,
    userId: dataOf<UserProfileData>(me).id,
    workspaceId: workspace!.id,
    organizationId: workspace!.organizationId,
  };
}

export type TestUser = Awaited<ReturnType<typeof signUp>>;

type WorkspaceAccess = Pick<TestUser, "token" | "workspaceId">;

export async function createTemplate(
  app: INestApplication<App>,
  { token, workspaceId }: WorkspaceAccess,
  name = "Welcome",
): Promise<TemplateData> {
  const path = `/workspaces/${workspaceId}/templates`;
  const response = await callApi(app, "post", path, token)
    .send({ name })
    .expect(201);
  return dataOf<TemplateData>(response);
}

/** Creates a Resend provider unless the fields say otherwise. */
export async function createSendProvider(
  app: INestApplication<App>,
  { token, workspaceId }: WorkspaceAccess,
  fields: object = {},
): Promise<SendProviderData> {
  const path = `/workspaces/${workspaceId}/send-providers`;
  const response = await callApi(app, "post", path, token)
    .send({
      type: "resend",
      name: "Resend",
      fromName: "Acme",
      fromEmail: "news@acme.test",
      credentials: { apiKey: "not-a-real-key" },
      ...fields,
    })
    .expect(201);
  return dataOf<SendProviderData>(response);
}
