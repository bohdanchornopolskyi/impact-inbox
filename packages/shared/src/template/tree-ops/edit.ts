import type { ContentBlock } from "../../schemas/template/blocks/content";
import type {
  ColumnBlock,
  RowBlock,
  SectionBlock,
} from "../../schemas/template/blocks/layout";
import type { TemplateContentData } from "../../schemas/template/content";
import { rowWithRedistributedColumnWidths } from "../column-widths";

type TreeMutationReason =
  | "noop"
  | "block_not_found"
  | "parent_not_found"
  | "invalid_block_type"
  | "invalid_target"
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

export function insertContentBlock(
  column: ColumnBlock,
  block: ContentBlock,
  index?: number,
): ColumnBlock {
  const children = [...column.children];
  const targetIndex =
    index === undefined ? children.length : Math.max(0, Math.min(index, children.length));
  children.splice(targetIndex, 0, block);

  return {
    ...column,
    children,
  };
}

export function clampIndex(index: number, length: number): number {
  return Math.max(0, Math.min(index, length));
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
  index: number,
): TemplateContentData {
  const body = [...content.body];
  body.splice(clampIndex(index, body.length), 0, section);
  return { ...content, body };
}

export function insertRowAt(
  content: TemplateContentData,
  sectionId: string,
  row: RowBlock,
  index: number,
): TemplateContentData {
  return mapSections(content, (section) => {
    if (section.id !== sectionId) {
      return section;
    }

    const children = [...section.children];
    children.splice(clampIndex(index, children.length), 0, row);
    return { ...section, children };
  });
}

export function insertColumnAt(
  content: TemplateContentData,
  rowId: string,
  column: ColumnBlock,
  index: number,
): TemplateContentData {
  return mapSections(content, (section) => ({
    ...section,
    children: section.children.map((row) => {
      if (row.id !== rowId) {
        return row;
      }

      const children = [...row.children];
      children.splice(clampIndex(index, children.length), 0, column);
      return rowWithRedistributedColumnWidths({ ...row, children });
    }),
  }));
}
