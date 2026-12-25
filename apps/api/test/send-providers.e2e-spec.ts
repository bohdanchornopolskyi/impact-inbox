import { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { db, sendProviders } from "@repo/db";
import { type ApiFailure, type SendProviderData } from "@repo/shared";
import { App } from "supertest/types";
import { callApi, dataOf, signUp } from "./helpers/api";
import { createE2eApp } from "./helpers/create-e2e-app";

const apiKey = "re_e2e_secret_key_1234";

describe("Send providers (e2e)", () => {
  let app: INestApplication<App>;
  let authToken: string;
  let workspaceId: string;

  function send(method: "get" | "post" | "patch" | "delete", path: string) {
    return callApi(
      app,
      method,
      `/workspaces/${workspaceId}/send-providers${path}`,
      authToken,
    );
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
    return dataOf<SendProviderData>(response);
  }

  async function defaults(): Promise<string[]> {
    const response = await send("get", "").expect(200);
    return dataOf<SendProviderData[]>(response)
      .filter((provider) => provider.isDefault)
      .map((provider) => provider.name);
  }

  beforeAll(async () => {
    app = await createE2eApp();

    ({ token: authToken, workspaceId } = await signUp(app));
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
    const template = await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/templates`,
      authToken,
    )
      .send({ name: "Test send" })
      .expect(201);
    const path = `/workspaces/${workspaceId}/templates/${dataOf(template).id}/test-send`;

    const response = await callApi(app, "post", path, authToken)
      .send({})
      .expect(400);
    expect((response.body as ApiFailure).error.message).toContain(
      "Add a send provider",
    );

    await callApi(app, "post", path, authToken)
      .send({ to: "someone@example.com" })
      .expect(400);
  });
});
