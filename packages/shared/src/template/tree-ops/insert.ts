import type { BrandKitData } from "../../schemas/brand-kit";
import type { PhysicalAddressData } from "../../schemas/physical-address";
import type { ContentBlock } from "../../schemas/template/blocks/content";
import type { SectionBlock } from "../../schemas/template/blocks/layout";
import type { TemplateContentData } from "../../schemas/template/content";
import type { TemplateSettings } from "../../schemas/template/settings";
import { TEMPLATE_DEFAULT_COLORS } from "../../constants/template";
import { cloneBlockWithNewIds } from "../clone-block";
import { contrastRatio, readableTextColor } from "../color-contrast";
import {
  createContentBlock,
  createColumnBlock,
  createRowBlock,
  createSectionBlock,
} from "../create-block";
import { fillPlaceholderAddress } from "../email-compliance";
import { cloneSectionBlock, isEmptyModuleSection } from "../module-starters";
import type { TreeMutationResult } from "./edit";
import type { BlockPath } from "./find";
import {
  unchanged,
  changed,
  insertSectionAt,
  insertRowAt,
  insertColumnAt,
  insertContentBlockAt,
} from "./edit";
import { isContentBlock, findBlock } from "./find";

const MIN_BUTTON_CONTRAST = 1.5;

function backgroundBehind(content: TemplateContentData, path: BlockPath): string {
  const section = content.body[path.sectionIndex];
  const row = section?.children[path.rowIndex ?? 0];
  const column = row?.children[path.columnIndex ?? 0];
  const own = [column, row, section]
    .map((block) => block?.styles?.backgroundColor)
    .find((color) => color && color !== "transparent");

  return (
    own ??
    content.settings.contentBackgroundColor ??
    TEMPLATE_DEFAULT_COLORS.contentBackground
  );
}

function withReadableColors(
  block: ContentBlock,
  background: string,
  settings: TemplateSettings,
): ContentBlock {
  const light = TEMPLATE_DEFAULT_COLORS.contentBackground;
  const lightContrast = contrastRatio(light, background) ?? 0;

  if (block.type === "heading" || block.type === "text" || block.type === "richtext") {
    const color =
      block.props.color ?? settings.textColor ?? TEMPLATE_DEFAULT_COLORS.text;
    const readable = readableTextColor(color, background);
    return readable === color
      ? block
      : ({ ...block, props: { ...block.props, color: readable } } as ContentBlock);
  }

  if (block.type === "button") {
    const contrast = contrastRatio(block.props.backgroundColor ?? "", background);
    return contrast !== null && contrast < MIN_BUTTON_CONTRAST && lightContrast > contrast
      ? {
          ...block,
          props: {
            ...block.props,
            backgroundColor: light,
            textColor: TEMPLATE_DEFAULT_COLORS.heading,
          },
        }
      : block;
  }

  return block;
}

export function addContentBlock(
  content: TemplateContentData,
  columnId: string,
  blockType: ContentBlock["type"],
  index?: number,
  brandKit?: BrandKitData | null,
  physicalAddress?: PhysicalAddressData | null,
): TreeMutationResult {
  const targetColumn = findBlock(content, columnId);
  if (!targetColumn || targetColumn.block.type !== "column") {
    return unchanged(content, "parent_not_found");
  }

  const block = withReadableColors(
    createContentBlock(blockType, brandKit, content.settings),
    backgroundBehind(content, targetColumn.path),
    content.settings,
  );

  return changed(
    insertContentBlockAt(
      content,
      columnId,
      fillPlaceholderAddress(block, physicalAddress),
      index,
    ),
    block.id,
  );
}

export function addSection(
  content: TemplateContentData,
  index?: number,
  brandKit?: BrandKitData | null,
): TreeMutationResult {
  const section = createSectionBlock(brandKit);
  return insertSection(content, section, index);
}

export function insertSection(
  content: TemplateContentData,
  section: SectionBlock,
  index?: number,
): TreeMutationResult {
  return changed(insertSectionAt(content, section, index), section.id);
}

/** Inserts a copy of a ready-made section, taking the place of an untouched blank canvas. */
export function insertModuleSection(
  content: TemplateContentData,
  section: SectionBlock,
  index?: number,
  physicalAddress?: PhysicalAddressData | null,
): TreeMutationResult {
  const isBlank = content.body.length === 1 && content.body.every(isEmptyModuleSection);
  return insertSection(
    isBlank ? { ...content, body: [] } : content,
    cloneSectionBlock({
      ...section,
      children: section.children.map((row) => ({
        ...row,
        children: row.children.map((column) => ({
          ...column,
          children: column.children.map((block) =>
            fillPlaceholderAddress(block, physicalAddress),
          ),
        })),
      })),
    }),
    index,
  );
}

export function addRow(
  content: TemplateContentData,
  sectionId: string,
  index?: number,
  brandKit?: BrandKitData | null,
  columnWidths?: readonly number[],
): TreeMutationResult {
  const targetSection = findBlock(content, sectionId);
  if (!targetSection || targetSection.block.type !== "section") {
    return unchanged(content, "parent_not_found");
  }

  const row = createRowBlock(brandKit, columnWidths);

  return changed(insertRowAt(content, sectionId, row, index), row.id);
}

export function addColumn(
  content: TemplateContentData,
  rowId: string,
  index?: number,
  brandKit?: BrandKitData | null,
): TreeMutationResult {
  const targetRow = findBlock(content, rowId);
  if (!targetRow || targetRow.block.type !== "row") {
    return unchanged(content, "parent_not_found");
  }

  const column = createColumnBlock(brandKit);

  return changed(insertColumnAt(content, rowId, column, index), column.id);
}

/**
 * Inserts a copy of a block directly after the original, with fresh ids across the
 * whole subtree. Duplicating a column redistributes the row's column widths.
 */
export function duplicateBlock(
  content: TemplateContentData,
  blockId: string,
): TreeMutationResult {
  const found = findBlock(content, blockId);
  if (!found) {
    return unchanged(content, "block_not_found");
  }

  const { block, path } = found;

  if (block.type === "section") {
    const clone = cloneBlockWithNewIds(block);
    return changed(
      insertSectionAt(content, clone, path.sectionIndex + 1),
      clone.id,
    );
  }

  if (block.type === "row" && path.rowIndex !== undefined) {
    const sectionId = content.body[path.sectionIndex]?.id;
    if (!sectionId) {
      return unchanged(content, "parent_not_found");
    }

    const clone = cloneBlockWithNewIds(block);
    return changed(
      insertRowAt(content, sectionId, clone, path.rowIndex + 1),
      clone.id,
    );
  }

  if (
    block.type === "column" &&
    path.rowIndex !== undefined &&
    path.columnIndex !== undefined
  ) {
    const rowId = content.body[path.sectionIndex]?.children[path.rowIndex]?.id;
    if (!rowId) {
      return unchanged(content, "parent_not_found");
    }

    const clone = cloneBlockWithNewIds(block);
    return changed(
      insertColumnAt(content, rowId, clone, path.columnIndex + 1),
      clone.id,
    );
  }

  if (
    !isContentBlock(block) ||
    !found.parentColumnId ||
    path.contentIndex === undefined
  ) {
    return unchanged(content, "block_not_found");
  }

  const clone = cloneBlockWithNewIds(block);
  return changed(
    insertContentBlockAt(
      content,
      found.parentColumnId,
      clone,
      path.contentIndex + 1,
    ),
    clone.id,
  );
}
