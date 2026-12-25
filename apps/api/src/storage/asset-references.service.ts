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
    const references = await this.findReferences(organizationId, url);

    for (const { id, brandKit } of references.workspaces) {
      await this.db
        .update(workspaces)
        .set({ brandKit: { ...brandKit!, logoUrl: "" } })
        .where(eq(workspaces.id, id));
    }
    for (const { id, content } of references.templates) {
      await this.db
        .update(templates)
        .set({ content: stripAssetUrlFromContent(content, url) })
        .where(eq(templates.id, id));
    }
    for (const { id, content } of references.revisions) {
      await this.db
        .update(templateRevisions)
        .set({ content: stripAssetUrlFromContent(content, url) })
        .where(eq(templateRevisions.id, id));
    }
    for (const { id, content } of references.modules) {
      await this.db
        .update(workspaceModules)
        .set({ content: stripAssetUrlFromSection(content, url) })
        .where(eq(workspaceModules.id, id));
    }
  }

  async findAssetUsage(
    organizationId: string,
    url: string,
  ): Promise<OrganizationAssetUsageData> {
    const references = await this.findReferences(organizationId, url);

    return {
      inUse: Object.values(references).some((rows) => rows.length > 0),
      templateNames: references.templates.map(({ name }) => name),
      revisionCount: references.revisions.length,
      moduleNames: references.modules.map(({ name }) => name),
      brandKitWorkspaces: references.workspaces.map(({ name }) => name),
    };
  }

  /** A revision can use the asset after its template stopped using it, so each is checked. */
  private async findReferences(organizationId: string, url: string) {
    const orgWorkspaces = await this.db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        brandKit: workspaces.brandKit,
      })
      .from(workspaces)
      .where(eq(workspaces.organizationId, organizationId));
    const workspaceIds = orgWorkspaces.map(({ id }) => id);

    const orgTemplates = await this.db
      .select({
        id: templates.id,
        name: templates.name,
        content: templates.content,
      })
      .from(templates)
      .where(inArray(templates.workspaceId, workspaceIds));

    const orgRevisions = await this.db
      .select({
        id: templateRevisions.id,
        content: templateRevisions.content,
      })
      .from(templateRevisions)
      .where(
        inArray(
          templateRevisions.templateId,
          orgTemplates.map(({ id }) => id),
        ),
      );

    const orgModules = await this.db
      .select({
        id: workspaceModules.id,
        name: workspaceModules.name,
        content: workspaceModules.content,
      })
      .from(workspaceModules)
      .where(inArray(workspaceModules.workspaceId, workspaceIds));

    return {
      workspaces: orgWorkspaces.filter(
        ({ brandKit }) => brandKit?.logoUrl === url,
      ),
      templates: orgTemplates.filter(({ content }) =>
        templateContentUsesAssetUrl(content, url),
      ),
      revisions: orgRevisions.filter(({ content }) =>
        templateContentUsesAssetUrl(content, url),
      ),
      modules: orgModules.filter(({ content }) =>
        sectionUsesAssetUrl(content, url),
      ),
    };
  }
}
