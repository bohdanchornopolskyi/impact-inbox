import type { TemplateContentData } from "../../schemas/template/content";
import type { TemplateSettings } from "../../schemas/template/settings";
import type { BlockStyles } from "../../schemas/template/styles";
import { templateSettingsSchema } from "../../schemas/template/settings";
import type { TreeMutationResult } from "./edit";
import type { TemplateBlock } from "./find";
import { unchanged, changed, mapBlock } from "./edit";
import { findBlock } from "./find";

export function updateSettings(
  content: TemplateContentData,
  settings: Partial<TemplateSettings>,
): TemplateContentData {
  const merged = templateSettingsSchema.parse({
    ...content.settings,
    ...settings,
  });

  return {
    ...content,
    settings: merged,
  };
}

export function updateBlockProps(
  content: TemplateContentData,
  blockId: string,
  props: Record<string, unknown>,
): TemplateContentData {
  return mapBlock(content, blockId, (block) => ({
    ...block,
    props: { ...block.props, ...props },
  }));
}

function mergeBlockStyles(
  block: { styles?: BlockStyles },
  styles: Partial<BlockStyles>,
): BlockStyles | undefined {
  const merged: Record<string, unknown> = { ...(block.styles ?? {}) };

  for (const [key, value] of Object.entries(styles)) {
    if (value === undefined) {
      delete merged[key];
    } else {
      merged[key] = value;
    }
  }

  return Object.keys(merged).length > 0 ? (merged as BlockStyles) : undefined;
}

export function updateBlockStyles(
  content: TemplateContentData,
  blockId: string,
  styles: Partial<BlockStyles>,
): TemplateContentData {
  return assignBlockStyles(content, blockId, (block) => mergeBlockStyles(block, styles));
}

export function replaceBlockStyles(
  content: TemplateContentData,
  blockId: string,
  styles: BlockStyles | undefined,
): TreeMutationResult {
  const found = findBlock(content, blockId);
  if (!found) {
    return unchanged(content, "block_not_found");
  }

  const nextStyles =
    styles && Object.keys(styles).length > 0 ? styles : undefined;
  if (JSON.stringify(found.block.styles ?? null) === JSON.stringify(nextStyles ?? null)) {
    return unchanged(content, "noop");
  }

  return changed(assignBlockStyles(content, blockId, () => nextStyles));
}

function assignBlockStyles(
  content: TemplateContentData,
  blockId: string,
  resolve: (block: TemplateBlock) => BlockStyles | undefined,
): TemplateContentData {
  return mapBlock(content, blockId, (block) => ({
    ...block,
    styles: resolve(block),
  }));
}
