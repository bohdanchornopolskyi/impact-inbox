import type {
  ColumnBlock,
  RowBlock,
  SectionBlock,
} from "../../schemas/template/blocks/layout";
import type { TemplateContentData } from "../../schemas/template/content";
import { rowWithRedistributedColumnWidths } from "../column-widths";
import type { TreeMutationResult } from "./edit";
import {
  unchanged,
  changed,
  mapSections,
  insertContentBlock,
  clampIndex,
  arrayMove,
  reorderColumns,
  insertSectionAt,
  insertRowAt,
  insertColumnAt,
} from "./edit";
import {
  isContentBlock,
  findBlock,
  isDescendantOf,
  siblingPosition,
} from "./find";
import { removeBlock } from "./remove";

function extractSection(
  content: TemplateContentData,
  sectionId: string,
): { content: TemplateContentData; block: SectionBlock } | undefined {
  const found = findBlock(content, sectionId);
  if (!found || found.block.type !== "section") {
    return undefined;
  }

  return {
    block: found.block,
    content: {
      ...content,
      body: content.body.filter((section) => section.id !== sectionId),
    },
  };
}

function extractRow(
  content: TemplateContentData,
  rowId: string,
): { content: TemplateContentData; block: RowBlock } | undefined {
  const found = findBlock(content, rowId);
  if (!found || found.block.type !== "row" || found.path.rowIndex === undefined) {
    return undefined;
  }

  const { sectionIndex, rowIndex } = found.path;

  return {
    block: found.block,
    content: mapSections(content, (section, index) => {
      if (index !== sectionIndex) {
        return section;
      }

      return {
        ...section,
        children: section.children.filter((_, childIndex) => childIndex !== rowIndex),
      };
    }),
  };
}

function extractColumn(
  content: TemplateContentData,
  columnId: string,
): { content: TemplateContentData; block: ColumnBlock } | undefined {
  const found = findBlock(content, columnId);
  if (
    !found ||
    found.block.type !== "column" ||
    found.path.rowIndex === undefined ||
    found.path.columnIndex === undefined
  ) {
    return undefined;
  }

  const { sectionIndex, rowIndex, columnIndex } = found.path;

  return {
    block: found.block,
    content: mapSections(content, (section, index) => {
      if (index !== sectionIndex) {
        return section;
      }

      return {
        ...section,
        children: section.children.map((row, currentRowIndex) => {
          if (currentRowIndex !== rowIndex) {
            return row;
          }

          return rowWithRedistributedColumnWidths({
            ...row,
            children: row.children.filter(
              (_, childIndex) => childIndex !== columnIndex,
            ),
          });
        }),
      };
    }),
  };
}

export function moveSection(
  content: TemplateContentData,
  sectionId: string,
  targetIndex: number,
): TreeMutationResult {
  const found = findBlock(content, sectionId);
  if (!found || found.block.type !== "section") {
    return unchanged(content, "block_not_found");
  }

  const sourceIndex = found.path.sectionIndex;
  if (sourceIndex === targetIndex || sourceIndex + 1 === targetIndex) {
    return unchanged(content, "noop");
  }

  const extracted = extractSection(content, sectionId);
  if (!extracted) {
    return unchanged(content, "block_not_found");
  }

  const adjustedIndex =
    sourceIndex < targetIndex ? targetIndex - 1 : targetIndex;

  return changed(
    insertSectionAt(extracted.content, extracted.block, adjustedIndex),
  );
}

export function moveRow(
  content: TemplateContentData,
  rowId: string,
  targetSectionId: string,
  targetIndex: number,
): TreeMutationResult {
  const found = findBlock(content, rowId);
  if (!found || found.block.type !== "row" || found.path.rowIndex === undefined) {
    return unchanged(content, "block_not_found");
  }

  const targetSection = findBlock(content, targetSectionId);
  if (!targetSection || targetSection.block.type !== "section") {
    return unchanged(content, "parent_not_found");
  }

  if (isDescendantOf(content, rowId, targetSectionId)) {
    return unchanged(content, "descendant_move");
  }

  const sourceSectionId = content.body[found.path.sectionIndex]?.id;
  if (!sourceSectionId) {
    return unchanged(content, "block_not_found");
  }

  if (sourceSectionId === targetSectionId) {
    const sourceIndex = found.path.rowIndex;
    if (sourceIndex === targetIndex || sourceIndex + 1 === targetIndex) {
      return unchanged(content, "noop");
    }

    return changed(
      mapSections(content, (section) => {
        if (section.id !== targetSectionId) {
          return section;
        }

        return {
          ...section,
          children: arrayMove(section.children, sourceIndex, targetIndex),
        };
      }),
    );
  }

  const extracted = extractRow(content, rowId);
  if (!extracted) {
    return unchanged(content, "block_not_found");
  }

  return changed(
    insertRowAt(
      extracted.content,
      targetSectionId,
      extracted.block,
      targetIndex,
    ),
  );
}

export function moveColumn(
  content: TemplateContentData,
  columnId: string,
  targetRowId: string,
  targetIndex: number,
): TreeMutationResult {
  const found = findBlock(content, columnId);
  if (
    !found ||
    found.block.type !== "column" ||
    found.path.rowIndex === undefined ||
    found.path.columnIndex === undefined
  ) {
    return unchanged(content, "block_not_found");
  }

  const targetRow = findBlock(content, targetRowId);
  if (!targetRow || targetRow.block.type !== "row") {
    return unchanged(content, "parent_not_found");
  }

  if (isDescendantOf(content, columnId, targetRowId)) {
    return unchanged(content, "descendant_move");
  }

  const sourceRowId =
    content.body[found.path.sectionIndex]?.children[found.path.rowIndex]?.id;
  if (!sourceRowId) {
    return unchanged(content, "block_not_found");
  }

  if (sourceRowId === targetRowId) {
    const sourceIndex = found.path.columnIndex;
    if (sourceIndex === targetIndex || sourceIndex + 1 === targetIndex) {
      return unchanged(content, "noop");
    }

    return changed(
      mapSections(content, (section) => ({
        ...section,
        children: section.children.map((row) =>
          row.id === targetRowId
            ? reorderColumns(row, sourceIndex, targetIndex)
            : row,
        ),
      })),
    );
  }

  const extracted = extractColumn(content, columnId);
  if (!extracted) {
    return unchanged(content, "block_not_found");
  }

  return changed(
    insertColumnAt(
      extracted.content,
      targetRowId,
      extracted.block,
      targetIndex,
    ),
  );
}

export function resolveStructurePanelContentTarget(
  content: TemplateContentData,
  activeId: string,
  target:
    | { kind: "append"; columnId: string }
    | { kind: "column"; columnId: string }
    | { kind: "content"; blockId: string },
): { columnId: string; index: number } | null {
  const activeFound = findBlock(content, activeId);
  if (!activeFound || !isContentBlock(activeFound.block)) {
    return null;
  }

  const sourceIndex = activeFound.path.contentIndex;
  if (sourceIndex === undefined) {
    return null;
  }

  if (target.kind === "append" || target.kind === "column") {
    const column = findBlock(content, target.columnId);
    if (!column || column.block.type !== "column") {
      return null;
    }

    const appendIndex =
      activeFound.parentColumnId === target.columnId
        ? Math.max(0, column.block.children.length - 1)
        : column.block.children.length;

    return {
      columnId: target.columnId,
      index: appendIndex,
    };
  }

  const overFound = findBlock(content, target.blockId);
  if (
    !overFound ||
    !isContentBlock(overFound.block) ||
    !overFound.parentColumnId ||
    overFound.path.contentIndex === undefined
  ) {
    return null;
  }

  return {
    columnId: overFound.parentColumnId,
    index: overFound.path.contentIndex,
  };
}

export function moveContentBlock(
  content: TemplateContentData,
  blockId: string,
  targetColumnId: string,
  targetIndex: number,
): TreeMutationResult {
  const found = findBlock(content, blockId);
  if (!found || !isContentBlock(found.block)) {
    return unchanged(content, "block_not_found");
  }

  const sourceIndex = found.path.contentIndex;
  if (sourceIndex === undefined) {
    return unchanged(content, "block_not_found");
  }

  const targetColumn = findBlock(content, targetColumnId);
  if (!targetColumn || targetColumn.block.type !== "column") {
    return unchanged(content, "parent_not_found");
  }

  const sourceColumnId = found.parentColumnId;
  const block = found.block;

  if (sourceColumnId === targetColumnId) {
    if (sourceIndex === targetIndex) {
      return unchanged(content, "noop");
    }

    return changed(
      mapSections(content, (section) => ({
        ...section,
        children: section.children.map((row) => ({
          ...row,
          children: row.children.map((column) => {
            if (column.id !== targetColumnId) {
              return column;
            }

            return {
              ...column,
              children: arrayMove(column.children, sourceIndex, targetIndex),
            };
          }),
        })),
      })),
    );
  }

  const withoutBlock = removeBlock(content, blockId).content;
  const clampedIndex = clampIndex(
    targetIndex,
    targetColumn.block.children.length,
  );

  return changed(
    mapSections(withoutBlock, (section) => ({
      ...section,
      children: section.children.map((row) => ({
        ...row,
        children: row.children.map((column) =>
          column.id === targetColumnId
            ? insertContentBlock(column, block, clampedIndex)
            : column,
        ),
      })),
    })),
  );
}

export type NudgeDirection = -1 | 1;

export function blockNudgeAvailability(
  content: TemplateContentData,
  blockId: string,
): { up: boolean; down: boolean } {
  const found = findBlock(content, blockId);
  const position = found ? siblingPosition(content, found) : null;
  if (!position) {
    return { up: false, down: false };
  }

  return { up: position.index > 0, down: position.index < position.count - 1 };
}

export function nudgeBlock(
  content: TemplateContentData,
  blockId: string,
  direction: NudgeDirection,
): TreeMutationResult {
  const found = findBlock(content, blockId);
  const position = found ? siblingPosition(content, found) : null;
  if (!found || !position) {
    return unchanged(content, "block_not_found");
  }

  const { index, count } = position;
  const next = index + direction;
  if (next < 0 || next >= count) {
    return unchanged(content, "noop");
  }

  const { block, path } = found;
  if (isContentBlock(block)) {
    return found.parentColumnId
      ? moveContentBlock(content, blockId, found.parentColumnId, next)
      : unchanged(content, "block_not_found");
  }

  if (block.type === "section") {
    return changed({ ...content, body: arrayMove(content.body, index, next) });
  }

  return changed(
    mapSections(content, (section, sectionIndex) => {
      if (sectionIndex !== path.sectionIndex) {
        return section;
      }
      if (block.type === "row") {
        return { ...section, children: arrayMove(section.children, index, next) };
      }
      return {
        ...section,
        children: section.children.map((row, rowIndex) =>
          rowIndex === path.rowIndex ? reorderColumns(row, index, next) : row,
        ),
      };
    }),
  );
}
