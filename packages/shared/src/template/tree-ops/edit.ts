import type { ContentBlock } from "../../schemas/template/blocks/content";
import type {
  ColumnBlock,
  RowBlock,
  SectionBlock,
} from "../../schemas/template/blocks/layout";
import type { TemplateContentData } from "../../schemas/template/content";
import { rowWithRedistributedColumnWidths } from "../column-widths";
import type { BlockPath, TemplateBlock } from "./find";

type TreeMutationReason =
  | "noop"
  | "block_not_found"
  | "parent_not_found"
  | "descendant_move";

export type TreeMutationResult = {
  content: TemplateContentData;
  changed: boolean;
  reason?: TreeMutationReason;
  blockId?: string;
};

export function unchanged(
  content: TemplateContentData,
  reason: TreeMutationReason,
): TreeMutationResult {
  return { content, changed: false, reason };
}

export function changed(
  content: TemplateContentData,
  blockId?: string,
): TreeMutationResult {
  return { content, changed: true, blockId };
}

export function mapSections(
  content: TemplateContentData,
  mapper: (section: SectionBlock, sectionIndex: number) => SectionBlock,
): TemplateContentData {
  return {
    ...content,
    body: content.body.map(mapper),
  };
}

export function mapColumn(
  content: TemplateContentData,
  columnId: string,
  mapper: (column: ColumnBlock) => ColumnBlock,
): TemplateContentData {
  return mapSections(content, (section) => ({
    ...section,
    children: section.children.map((row) => ({
      ...row,
      children: row.children.map((column) =>
        column.id === columnId ? mapper(column) : column,
      ),
    })),
  }));
}

/** Applies `mapper` to the block with this id, whatever its level. */
export function mapBlock(
  content: TemplateContentData,
  blockId: string,
  mapper: <T extends TemplateBlock>(block: T) => T,
): TemplateContentData {
  return mapSections(content, (section) => {
    if (section.id === blockId) {
      return mapper(section);
    }

    return {
      ...section,
      children: section.children.map((row) => {
        if (row.id === blockId) {
          return mapper(row);
        }

        return {
          ...row,
          children: row.children.map((column) => {
            if (column.id === blockId) {
              return mapper(column);
            }

            return {
              ...column,
              children: column.children.map((child) =>
                child.id === blockId ? mapper(child) : child,
              ),
            };
          }),
        };
      }),
    };
  });
}

function insertAt<T>(
  items: readonly T[],
  item: T,
  index = items.length,
): T[] {
  const result = [...items];
  result.splice(Math.max(0, Math.min(index, items.length)), 0, item);
  return result;
}

function withoutIndex<T>(items: readonly T[], index: number): T[] {
  return items.filter((_, itemIndex) => itemIndex !== index);
}

export function arrayMove<T>(array: readonly T[], from: number, to: number): T[] {
  const result = [...array];
  result.splice(to, 0, result.splice(from, 1)[0]!);
  return result;
}

export function reorderColumns(row: RowBlock, from: number, to: number): RowBlock {
  const { columnWidths } = row.props;
  return {
    ...row,
    props:
      columnWidths?.length === row.children.length
        ? { ...row.props, columnWidths: arrayMove(columnWidths, from, to) }
        : row.props,
    children: arrayMove(row.children, from, to),
  };
}

export function insertSectionAt(
  content: TemplateContentData,
  section: SectionBlock,
  index?: number,
): TemplateContentData {
  return { ...content, body: insertAt(content.body, section, index) };
}

export function insertRowAt(
  content: TemplateContentData,
  sectionId: string,
  row: RowBlock,
  index?: number,
): TemplateContentData {
  return mapSections(content, (section) =>
    section.id === sectionId
      ? { ...section, children: insertAt(section.children, row, index) }
      : section,
  );
}

export function insertColumnAt(
  content: TemplateContentData,
  rowId: string,
  column: ColumnBlock,
  index?: number,
): TemplateContentData {
  return mapSections(content, (section) => ({
    ...section,
    children: section.children.map((row) =>
      row.id === rowId
        ? rowWithRedistributedColumnWidths({
            ...row,
            children: insertAt(row.children, column, index),
          })
        : row,
    ),
  }));
}

export function insertContentBlockAt(
  content: TemplateContentData,
  columnId: string,
  block: ContentBlock,
  index?: number,
): TemplateContentData {
  return mapColumn(content, columnId, (column) => ({
    ...column,
    children: insertAt(column.children, block, index),
  }));
}

/** Removes only the block at `path`, even when that leaves its parent empty. */
export function removeAt(
  content: TemplateContentData,
  { sectionIndex, rowIndex, columnIndex, contentIndex }: BlockPath,
): TemplateContentData {
  if (rowIndex === undefined) {
    return { ...content, body: withoutIndex(content.body, sectionIndex) };
  }

  return mapSections(content, (section, currentSectionIndex) => {
    if (currentSectionIndex !== sectionIndex) {
      return section;
    }
    if (columnIndex === undefined) {
      return { ...section, children: withoutIndex(section.children, rowIndex) };
    }

    return {
      ...section,
      children: section.children.map((row, currentRowIndex) => {
        if (currentRowIndex !== rowIndex) {
          return row;
        }
        if (contentIndex === undefined) {
          return rowWithRedistributedColumnWidths({
            ...row,
            children: withoutIndex(row.children, columnIndex),
          });
        }

        return {
          ...row,
          children: row.children.map((column, currentColumnIndex) =>
            currentColumnIndex === columnIndex
              ? {
                  ...column,
                  children: withoutIndex(column.children, contentIndex),
                }
              : column,
          ),
        };
      }),
    };
  });
}
