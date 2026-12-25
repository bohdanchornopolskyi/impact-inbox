import { INestApplication } from "@nestjs/common";
import {
  addContentBlock,
  createEmptyTemplateContent,
  type TemplateContentData,
  type TemplateData,
  type TemplateExportData,
  type TemplateRevisionData,
} from "@repo/shared";
import request from "supertest";
import { App } from "supertest/types";
import { callApi, dataOf, signUp } from "./helpers/api";
import { createE2eApp } from "./helpers/create-e2e-app";

function buildWorkingContent(): TemplateContentData {
  const base = createEmptyTemplateContent();
  const columnId = base.body[0]!.children[0]!.children[0]!.id;
  const { content } = addContentBlock(base, columnId, "text");
  const column = content.body[0]!.children[0]!.children[0]!;
  const textBlock = column.children[0]!;

  if (textBlock.type !== "text") {
    throw new Error("Expected text block after addContentBlock");
  }

  return {
    ...content,
    body: [
      {
        ...content.body[0]!,
        children: [
          {
            ...content.body[0]!.children[0]!,
            children: [
              {
                ...column,
                children: [
                  {
                    ...textBlock,
                    props: { text: "Hello from e2e template" },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

describe("Templates (e2e)", () => {
  let app: INestApplication<App>;
  let authToken: string;
  let workspaceId: string;
  let otherAuthToken: string;
  let otherWorkspaceId: string;

  beforeAll(async () => {
    app = await createE2eApp();
    ({ token: authToken, workspaceId } = await signUp(app));
    ({ token: otherAuthToken, workspaceId: otherWorkspaceId } =
      await signUp(app));
  });

  afterAll(async () => {
    await app.close();
  });

  it("creates template, updates working copy, saves revision, and exports html/text", async () => {
    const createResponse = await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/templates`,
      authToken,
    )
      .send({ name: "Welcome email" })
      .expect(201);

    const created = dataOf<TemplateData>(createResponse);
    expect(created.id).toEqual(expect.any(String));
    expect(created.name).toBe("Welcome email");
    expect(created.workspaceId).toBe(workspaceId);

    const workingContent = buildWorkingContent();

    const updateResponse = await callApi(
      app,
      "patch",
      `/workspaces/${workspaceId}/templates/${created.id}`,
      authToken,
    )
      .send({
        content: workingContent,
        expectedUpdatedAt: created.updatedAt,
      })
      .expect(200);

    const updated = dataOf<TemplateData>(updateResponse);
    expect(
      updated.content.body[0]!.children[0]!.children[0]!.children,
    ).toHaveLength(1);
    expect(updated.updatedAt).not.toBe(created.updatedAt);

    const revisionResponse = await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/templates/${created.id}/revisions`,
      authToken,
    )
      .send({
        content: workingContent,
        expectedUpdatedAt: updated.updatedAt,
      })
      .expect(201);

    const revision = dataOf<TemplateRevisionData>(revisionResponse);
    expect(revision.id).toEqual(expect.any(String));
    expect(revision.templateId).toBe(created.id);
    expect(revision.content).toEqual(workingContent);

    const exportResponse = await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/templates/${created.id}/export`,
      authToken,
    ).expect(201);

    const exported = dataOf<TemplateExportData>(exportResponse);
    expect(exported.fileName).toBe("welcome-email.html");
    expect(exported.html).toContain("Hello from e2e template");
    expect(exported.text).toContain("Hello from e2e template");
  });

  it("duplicates a template without carrying revision history", async () => {
    const createResponse = await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/templates`,
      authToken,
    )
      .send({ name: "Newsletter", content: buildWorkingContent() })
      .expect(201);

    const source = dataOf<TemplateData>(createResponse);

    await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/templates/${source.id}/revisions`,
      authToken,
    )
      .send({
        content: source.content,
        expectedUpdatedAt: source.updatedAt,
      })
      .expect(201);

    const duplicateResponse = await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/templates/${source.id}/duplicate`,
      authToken,
    ).expect(201);

    const copy = dataOf<TemplateData>(duplicateResponse);
    expect(copy.id).not.toBe(source.id);
    expect(copy.name).toBe("Newsletter (copy)");
    expect(copy.workspaceId).toBe(workspaceId);
    expect(copy.content).toEqual(source.content);
    expect(copy.archivedAt).toBeNull();

    const copyRevisions = await callApi(
      app,
      "get",
      `/workspaces/${workspaceId}/templates/${copy.id}/revisions`,
      authToken,
    ).expect(200);

    expect(dataOf(copyRevisions)).toEqual([]);

    await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/templates/${source.id}/duplicate`,
      otherAuthToken,
    ).expect(403);
  });

  it("shows the restored version in the list preview", async () => {
    const templatesPath = `/workspaces/${workspaceId}/templates`;
    const created = dataOf<TemplateData>(
      await callApi(app, "post", templatesPath, authToken)
        .send({ name: "Restored" })
        .expect(201),
    );
    const path = `${templatesPath}/${created.id}`;
    const revision = dataOf<TemplateRevisionData>(
      await callApi(app, "post", `${path}/revisions`, authToken)
        .send({
          content: buildWorkingContent(),
          expectedUpdatedAt: created.updatedAt,
        })
        .expect(201),
    );
    const read = async () =>
      dataOf<TemplateData>(
        await callApi(app, "get", path, authToken).expect(200),
      );
    const emptied = dataOf<TemplateData>(
      await callApi(app, "patch", path, authToken)
        .send({
          content: createEmptyTemplateContent(),
          expectedUpdatedAt: (await read()).updatedAt,
        })
        .expect(200),
    );
    expect(emptied.listPreviewHtml).not.toContain("Hello from e2e template");

    const restored = dataOf<TemplateData>(
      await callApi(
        app,
        "post",
        `${path}/revisions/${revision.id}/restore`,
        authToken,
      )
        .send({ expectedUpdatedAt: emptied.updatedAt })
        .expect(201),
    );
    expect(restored.listPreviewHtml).toContain("Hello from e2e template");
    expect(await read()).toEqual(restored);
  });

  it("rejects unauthorized and wrong-workspace access", async () => {
    const createResponse = await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/templates`,
      authToken,
    )
      .send({ name: "Private template" })
      .expect(201);

    const templateId = dataOf<TemplateData>(createResponse).id;

    await request(app.getHttpServer())
      .get(`/api/workspaces/${workspaceId}/templates/${templateId}`)
      .expect(401);

    await callApi(
      app,
      "get",
      `/workspaces/${workspaceId}/templates/${templateId}`,
      otherAuthToken,
    ).expect(403);

    await callApi(
      app,
      "post",
      `/workspaces/${workspaceId}/templates/${templateId}/export`,
      otherAuthToken,
    ).expect(403);

    await callApi(
      app,
      "get",
      `/workspaces/${otherWorkspaceId}/templates/${templateId}`,
      otherAuthToken,
    ).expect(404);
  });
});
