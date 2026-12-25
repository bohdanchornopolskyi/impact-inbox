import type { ContentBlock } from "../../schemas/template/blocks/content";
import type { TemplateContentData } from "../../schemas/template/content";
import type { TemplateSettings } from "../../schemas/template/settings";
import type { BlockStyles } from "../../schemas/template/styles";
import { templateSettingsSchema } from "../../schemas/template/settings";
import type { TreeMutationResult } from "./edit";
import type { TemplateBlock } from "./find";
import { unchanged, changed, mapSections } from "./edit";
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
  return mapSections(content, (section) => {
    if (section.id === blockId) {
      return { ...section, props: { ...section.props, ...props } };
    }

    return {
      ...section,
      children: section.children.map((row) => {
        if (row.id === blockId) {
          return { ...row, props: { ...row.props, ...props } };
        }

        return {
          ...row,
          children: row.children.map((column) => {
            if (column.id === blockId) {
              return { ...column, props: { ...column.props, ...props } };
            }

            return {
              ...column,
              children: column.children.map((child) =>
                child.id === blockId
                  ? ({ ...child, props: { ...child.props, ...props } } as ContentBlock)
                  : child,
              ),
            };
          }),
        };
      }),
    };
  });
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
  return mapSections(content, (section) => {
    if (section.id === blockId) {
      return { ...section, styles: resolve(section) };
    }

    return {
      ...section,
      children: section.children.map((row) => {
        if (row.id === blockId) {
          return { ...row, styles: resolve(row) };
        }

        return {
          ...row,
          children: row.children.map((column) => {
            if (column.id === blockId) {
              return { ...column, styles: resolve(column) };
            }

            return {
              ...column,
              children: column.children.map((child) =>
                child.id === blockId
                  ? ({ ...child, styles: resolve(child) } as ContentBlock)
                  : child,
              ),
            };
          }),
        };
      }),
    };
  });
}
