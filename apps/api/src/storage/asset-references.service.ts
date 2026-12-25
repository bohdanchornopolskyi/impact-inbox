import { Inject, Injectable } from "@nestjs/common";
import { eq, inArray } from "drizzle-orm";
import {
  templateRevisions,
  templates,
  workspaceModules,
  workspaces,
  type Database,
} from "@repo/db";
import {
  sectionUsesAssetUrl,
  stripAssetUrlFromContent,
  stripAssetUrlFromSection,
  templateContentUsesAssetUrl,
  type OrganizationAssetUsageData,
} from "@repo/shared";
import { DATABASE_TOKEN } from "src/database/database.constants";

/** Finds and removes an asset's URL in the organization's templates, revisions, modules and brand kits. */
@Injectable()
export class AssetReferencesService {
  constructor(@Inject(DATABASE_TOKEN) private readonly db: Database) {}

  async detachAssetUrl(organizationId: string, url: string): Promise<void> {
    const orgWorkspaces = await this.db
      .select({
        id: workspaces.id,
        brandKit: workspaces.brandKit,
      })
      .from(workspaces)
      .where(eq(workspaces.organizationId, organizationId));

    const workspaceIds = orgWorkspaces.map((workspace) => workspace.id);
    if (workspaceIds.length === 0) {
      return;
    }

    for (const workspace of orgWorkspaces) {
      if (workspace.brandKit?.logoUrl !== url) {
        continue;
      }
      await this.db
        .update(workspaces)
        .set({
          brandKit: {
            ...workspace.brandKit,
            logoUrl: "",
          },
        })
        .where(eq(workspaces.id, workspace.id));
    }

    const templateRows = await this.db
      .select({
        id: templates.id,
        content: templates.content,
      })
      .from(templates)
      .where(inArray(templates.workspaceId, workspaceIds));

    for (const template of templateRows) {
      if (!templateContentUsesAssetUrl(template.content, url)) {
        continue;
      }
      await this.db
        .update(templates)
        .set({ content: stripAssetUrlFromContent(template.content, url) })
        .where(eq(templates.id, template.id));
    }

    if (templateRows.length > 0) {
      const revisionRows = await this.db
        .select({
          id: templateRevisions.id,
          content: templateRevisions.content,
        })
        .from(templateRevisions)
        .where(
          inArray(
            templateRevisions.templateId,
            templateRows.map((template) => template.id),
          ),
        );

      for (const revision of revisionRows) {
        if (!templateContentUsesAssetUrl(revision.content, url)) {
          continue;
        }
        await this.db
          .update(templateRevisions)
          .set({ content: stripAssetUrlFromContent(revision.content, url) })
          .where(eq(templateRevisions.id, revision.id));
      }
    }

    const moduleRows = await this.db
      .select({
        id: workspaceModules.id,
        content: workspaceModules.content,
      })
      .from(workspaceModules)
      .where(inArray(workspaceModules.workspaceId, workspaceIds));

    for (const module of moduleRows) {
      if (!sectionUsesAssetUrl(module.content, url)) {
        continue;
      }
      await this.db
        .update(workspaceModules)
        .set({
          content: stripAssetUrlFromSection(module.content, url),
        })
        .where(eq(workspaceModules.id, module.id));
    }
  }

  async findAssetUsage(
    organizationId: string,
    url: string,
  ): Promise<OrganizationAssetUsageData> {
    const orgWorkspaces = await this.db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        brandKit: workspaces.brandKit,
      })
      .from(workspaces)
      .where(eq(workspaces.organizationId, organizationId));

    const workspaceIds = orgWorkspaces.map((workspace) => workspace.id);
    const brandKitWorkspaces = orgWorkspaces
      .filter((workspace) => workspace.brandKit?.logoUrl === url)
      .map((workspace) => workspace.name);

    if (workspaceIds.length === 0) {
      return {
        inUse: brandKitWorkspaces.length > 0,
        templateNames: [],
        revisionCount: 0,
        moduleNames: [],
        brandKitWorkspaces,
      };
    }

    const templateRows = await this.db
      .select({
        id: templates.id,
        name: templates.name,
        content: templates.content,
      })
      .from(templates)
      .where(inArray(templates.workspaceId, workspaceIds));

    const templateNames = templateRows
      .filter((template) => templateContentUsesAssetUrl(template.content, url))
      .map((template) => template.name);

    let revisionCount = 0;
    if (templateRows.length > 0) {
      const revisionRows = await this.db
        .select({
          content: templateRevisions.content,
        })
        .from(templateRevisions)
        .where(
          inArray(
            templateRevisions.templateId,
            templateRows.map((template) => template.id),
          ),
        );

      revisionCount = revisionRows.filter((revision) =>
        templateContentUsesAssetUrl(revision.content, url),
      ).length;
    }

    const moduleRows = await this.db
      .select({
        name: workspaceModules.name,
        content: workspaceModules.content,
      })
      .from(workspaceModules)
      .where(inArray(workspaceModules.workspaceId, workspaceIds));

    const moduleNames = moduleRows
      .filter((module) => sectionUsesAssetUrl(module.content, url))
      .map((module) => module.name);

    const inUse =
      templateNames.length > 0 ||
      revisionCount > 0 ||
      moduleNames.length > 0 ||
      brandKitWorkspaces.length > 0;

    return {
      inUse,
      templateNames,
      revisionCount,
      moduleNames,
      brandKitWorkspaces,
    };
  }
}
