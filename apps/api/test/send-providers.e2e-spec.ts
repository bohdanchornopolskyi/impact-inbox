import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db, sendProviders } from "@repo/db";
import request from "supertest";
import { App } from "supertest/types";
import { createE2eApp } from "./helpers/create-e2e-app";

const testPassword = "TestPass1!";
const apiKey = "re_e2e_secret_key_1234";

describe("Send providers (e2e)", () => {
  let app: INestApplication<App>;
  let authToken: string;
  let workspaceId: string;

  function send(method: "get" | "post" | "patch" | "delete", path: string) {
    return request(app.getHttpServer())
      [method](`/api/workspaces/${workspaceId}/send-providers${path}`)
      .set("Authorization", `Bearer ${authToken}`);
  }

  async function createProvider(name: string, extra: object = {}) {
    const response = await send("post", "")
      .send({
        type: "resend",
        name,
        fromName: "Acme",
        fromEmail: "news@acme.test",
        credentials: { apiKey },
        ...extra,
      })
      .expect(201);
    return response.body.data;
  }

  async function defaults(): Promise<string[]> {
    const response = await send("get", "").expect(200);
    return response.body.data
      .filter((provider: { isDefault: boolean }) => provider.isDefault)
      .map((provider: { name: string }) => provider.name);
  }

  beforeAll(async () => {
    app = await createE2eApp();

    const signUpResponse = await request(app.getHttpServer())
      .post("/api/auth/sign-up")
      .send({
        email: `send-providers-e2e-${randomUUID()}@example.com`,
        name: "Send Providers E2E",
        password: testPassword,
        confirmPassword: testPassword,
      })
      .expect(201);
    authToken = signUpResponse.body.data.token;

    const workspacesResponse = await request(app.getHttpServer())
      .get("/api/workspaces")
      .set("Authorization", `Bearer ${authToken}`)
      .expect(200);
    workspaceId = workspacesResponse.body.data[0].id;
  });

  afterAll(async () => {
    await app.close();
  });

  it("keeps one default through create, switch and delete", async () => {
    const first = await createProvider("First");
    expect(first.isDefault).toBe(true);
    const second = await createProvider("Second");
    expect(second.isDefault).toBe(false);
    const third = await createProvider("Third", { isDefault: true });
    expect(await defaults()).toEqual(["Third"]);

    await send("patch", `/${second.id}`)
      .send({ type: "resend", isDefault: true })
      .expect(200);
    expect(await defaults()).toEqual(["Second"]);

    await send("delete", `/${second.id}`).expect(200);
    expect(await defaults()).toEqual(["First"]);

    await send("delete", `/${first.id}`).expect(200);
    await send("delete", `/${third.id}`).expect(200);
    expect(await defaults()).toEqual([]);
  });

  it("picks one default when providers are created at the same time", async () => {
    const created = await Promise.all(
      ["A", "B", "C"].map((name) => createProvider(name)),
    );
    expect(await defaults()).toHaveLength(1);
    for (const { id } of created) {
      await send("delete", `/${id}`).expect(200);
    }
  });

  it("stores credentials encrypted and returns only a hint", async () => {
    const created = await createProvider("Masked");
    expect(created.credentialHint).toBe("…1234");
    expect(JSON.stringify(created)).not.toContain(apiKey);

    const [row] = await db
      .select()
      .from(sendProviders)
      .where(eq(sendProviders.id, created.id));
    expect(row!.encryptedCredentials).toMatch(/^v1\./);
    expect(row!.encryptedCredentials).not.toContain(apiKey);

    await send("patch", `/${created.id}`)
      .send({ type: "smtp", name: "Changed" })
      .expect(400);
    await send("delete", `/${created.id}`).expect(200);
  });

  it("explains a template test send without a provider and refuses a recipient", async () => {
    const template = await request(app.getHttpServer())
      .post(`/api/workspaces/${workspaceId}/templates`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({ name: "Test send" })
      .expect(201);
    const path = `/api/workspaces/${workspaceId}/templates/${template.body.data.id}/test-send`;

    const response = await request(app.getHttpServer())
      .post(path)
      .set("Authorization", `Bearer ${authToken}`)
      .send({})
      .expect(400);
    expect(response.body.error.message).toContain("Add a send provider");

    await request(app.getHttpServer())
      .post(path)
      .set("Authorization", `Bearer ${authToken}`)
      .send({ to: "someone@example.com" })
      .expect(400);
  });
});
