import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import {
  type ApiSuccess,
  type AuthTokenData,
  type UserProfileData,
  type WorkspaceListItemData,
} from "@repo/shared";
import request, { type Response } from "supertest";
import { App } from "supertest/types";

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
  method: "get" | "post" | "patch" | "delete",
  path: string,
  token: string,
) {
  return request(app.getHttpServer())
    [method](`/api${path}`)
    .set("Authorization", `Bearer ${token}`);
}

/** Creates a user with the default organization and workspace. */
export async function signUp(
  app: INestApplication<App>,
  // Unique, because spec files run in parallel and the workspace slug comes from the name.
  name = `E2E ${randomUUID()}`,
) {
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
