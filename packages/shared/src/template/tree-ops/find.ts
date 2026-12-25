import type { ContentBlock } from "../../schemas/template/blocks/content";
import type {
  ColumnBlock,
  RowBlock,
  SectionBlock,
} from "../../schemas/template/blocks/layout";
import type { TemplateContentData } from "../../schemas/template/content";

export type TemplateBlock =
  | SectionBlock
  | RowBlock
  | ColumnBlock
  | ContentBlock;

export type BlockPath = {
  sectionIndex: number;
  rowIndex?: number;
  columnIndex?: number;
  contentIndex?: number;
};

type FoundBlock = {
  block: TemplateBlock;
  path: BlockPath;
  parentColumnId?: string;
};

export function isContentBlock(block: TemplateBlock): block is ContentBlock {
  return !["section", "row", "column"].includes(block.type);
}

export function findBlock(
  content: TemplateContentData,
  blockId: string,
): FoundBlock | undefined {
  for (let sectionIndex = 0; sectionIndex < content.body.length; sectionIndex += 1) {
    const section = content.body[sectionIndex];
    if (!section) {
      continue;
    }

    if (section.id === blockId) {
      return { block: section, path: { sectionIndex } };
    }

    for (let rowIndex = 0; rowIndex < section.children.length; rowIndex += 1) {
      const row = section.children[rowIndex];
      if (!row) {
        continue;
      }

      if (row.id === blockId) {
        return { block: row, path: { sectionIndex, rowIndex } };
      }

      for (let columnIndex = 0; columnIndex < row.children.length; columnIndex += 1) {
        const column = row.children[columnIndex];
        if (!column) {
          continue;
        }

        if (column.id === blockId) {
          return { block: column, path: { sectionIndex, rowIndex, columnIndex } };
        }

        for (let contentIndex = 0; contentIndex < column.children.length; contentIndex += 1) {
          const child = column.children[contentIndex];
          if (!child) {
            continue;
          }

          if (child.id === blockId) {
            return {
              block: child,
              path: { sectionIndex, rowIndex, columnIndex, contentIndex },
              parentColumnId: column.id,
            };
          }
        }
      }
    }
  }

  return undefined;
}

export function getFirstColumnId(content: TemplateContentData): string | undefined {
  const section = content.body[0];
  const row = section?.children[0];
  const column = row?.children[0];
  return column?.id;
}

export function resolveSectionId(
  content: TemplateContentData,
  selectedBlockId: string | null,
): string | undefined {
  if (content.body.length === 0) {
    return undefined;
  }

  if (!selectedBlockId) {
    return content.body.at(-1)?.id;
  }

  const found = findBlock(content, selectedBlockId);
  if (!found) {
    return content.body.at(-1)?.id;
  }

  if (found.block.type === "section") {
    return found.block.id;
  }

  return content.body[found.path.sectionIndex]?.id;
}

export function resolveRowId(
  content: TemplateContentData,
  selectedBlockId: string | null,
): string | undefined {
  if (!selectedBlockId) {
    const section = content.body.at(-1);
    return section?.children.at(-1)?.id ?? section?.children[0]?.id;
  }

  const found = findBlock(content, selectedBlockId);
  if (!found) {
    return undefined;
  }

  if (found.block.type === "row") {
    return found.block.id;
  }

  if (found.path.rowIndex !== undefined) {
    return content.body[found.path.sectionIndex]?.children[found.path.rowIndex]
      ?.id;
  }

  const section = content.body[found.path.sectionIndex];
  return section?.children.at(-1)?.id ?? section?.children[0]?.id;
}

export function resolveTargetColumnId(
  content: TemplateContentData,
  selectedBlockId: string | null,
): string | undefined {
  if (!selectedBlockId) {
    return getFirstColumnId(content);
  }

  const found = findBlock(content, selectedBlockId);
  if (!found) {
    return getFirstColumnId(content);
  }

  if (found.block.type === "column") {
    return found.block.id;
  }

  const { block } = found;
  const row =
    block.type === "section"
      ? block.children.at(-1)
      : block.type === "row"
        ? block
        : undefined;

  return (
    found.parentColumnId ?? row?.children[0]?.id ?? getFirstColumnId(content)
  );
}

export function isDescendantOf(
  content: TemplateContentData,
  ancestorId: string,
  blockId: string,
): boolean {
  if (ancestorId === blockId) {
    return true;
  }

  const ancestor = findBlock(content, ancestorId);
  if (!ancestor) {
    return false;
  }

  function walk(block: TemplateBlock): boolean {
    if (block.id === blockId) {
      return true;
    }

    if (block.type === "section") {
      return block.children.some(walk);
    }

    if (block.type === "row") {
      return block.children.some(walk);
    }

    if (block.type === "column") {
      return block.children.some(walk);
    }

    return false;
  }

  return walk(ancestor.block);
}

export function siblingPosition(
  content: TemplateContentData,
  found: FoundBlock,
): { index: number; count: number } | null {
  return siblingPositionAt(content, found.path);
}

export function siblingPositionAt(
  content: TemplateContentData,
  path: BlockPath,
): { index: number; count: number } | null {
  const section = content.body[path.sectionIndex];
  if (!section) {
    return null;
  }
  if (path.rowIndex === undefined) {
    return { index: path.sectionIndex, count: content.body.length };
  }

  const row = section.children[path.rowIndex];
  if (!row) {
    return null;
  }
  if (path.columnIndex === undefined) {
    return { index: path.rowIndex, count: section.children.length };
  }

  const column = row.children[path.columnIndex];
  if (!column) {
    return null;
  }
  if (path.contentIndex === undefined) {
    return { index: path.columnIndex, count: row.children.length };
  }

  return { index: path.contentIndex, count: column.children.length };
}
