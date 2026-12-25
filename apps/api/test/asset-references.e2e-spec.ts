import { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import {
  db,
  templateRevisions,
  templates,
  workspaceModules,
  workspaces,
} from "@repo/db";
import {
  addContentBlock,
  createEmptyTemplateContent,
  EMPTY_BRAND_KIT_FIELDS,
  getFirstColumnId,
  updateBlockProps,
} from "@repo/shared";
import { App } from "supertest/types";
import { AssetReferencesService } from "../src/storage/asset-references.service";
import { signUp } from "./helpers/api";
import { createE2eApp, withoutSendQueue } from "./helpers/create-e2e-app";

const url = "https://cdn.example.com/orgs/a/assets/1.png";

function contentWithImage() {
  const empty = createEmptyTemplateContent();
  const added = addContentBlock(empty, getFirstColumnId(empty)!, "image");
  return updateBlockProps(added.content, added.blockId!, { src: url });
}

describe("Asset references (e2e)", () => {
  let app: INestApplication<App>;
  let assetReferences: AssetReferencesService;

  beforeAll(async () => {
    app = await createE2eApp(withoutSendQueue);
    assetReferences = app.get(AssetReferencesService);
  });

  afterAll(() => app.close());

  async function useAssetEverywhere() {
    const { workspaceId, organizationId } = await signUp(app);
    const content = contentWithImage();
    const [current, former] = await db
      .insert(templates)
      .values([
        { workspaceId, name: "Current", content },
        {
          workspaceId,
          name: "Former",
          content: createEmptyTemplateContent(),
        },
      ])
      .returning();
    await db.insert(templateRevisions).values([
      { templateId: current!.id, content },
      { templateId: former!.id, content },
    ]);
    await db
      .insert(workspaceModules)
      .values({ workspaceId, name: "Hero", content: content.body[0]! });
    const [workspace] = await db
      .update(workspaces)
      .set({ brandKit: { ...EMPTY_BRAND_KIT_FIELDS, logoUrl: url } })
      .where(eq(workspaces.id, workspaceId))
      .returning();
    return {
      organizationId,
      usage: {
        inUse: true,
        templateNames: ["Current"],
        revisionCount: 2,
        moduleNames: ["Hero"],
        brandKitWorkspaces: [workspace!.name],
      },
    };
  }

  it("finds and removes the asset everywhere in one organization", async () => {
    const own = await useAssetEverywhere();
    const other = await useAssetEverywhere();
    expect(
      await assetReferences.findAssetUsage(own.organizationId, url),
    ).toEqual(own.usage);

    await assetReferences.detachAssetUrl(own.organizationId, url);

    expect(
      await assetReferences.findAssetUsage(own.organizationId, url),
    ).toEqual({
      inUse: false,
      templateNames: [],
      revisionCount: 0,
      moduleNames: [],
      brandKitWorkspaces: [],
    });
    expect(
      await assetReferences.findAssetUsage(other.organizationId, url),
    ).toEqual(other.usage);
  });
});
