import type { TemplateContentData } from "../../schemas/template/content";
import { rowWithRedistributedColumnWidths } from "../column-widths";
import type { TreeMutationResult } from "./edit";
import type { BlockPath } from "./find";
import { unchanged, changed, mapSections } from "./edit";
import { findBlock, siblingPositionAt } from "./find";

export function removeBlock(
  content: TemplateContentData,
  blockId: string,
): TreeMutationResult {
  const found = findBlock(content, blockId);
  if (!found) {
    return unchanged(content, "block_not_found");
  }

  const path = resolveRemovalPath(content, found.path);
  if (!path) {
    return unchanged(content, "noop");
  }

  if (path.contentIndex !== undefined) {
    return changed(mapSections(content, (section, sectionIndex) => {
      if (sectionIndex !== path.sectionIndex) {
        return section;
      }

      return {
        ...section,
        children: section.children.map((row, rowIndex) => {
          if (rowIndex !== path.rowIndex) {
            return row;
          }

          return {
            ...row,
            children: row.children.map((column, columnIndex) => {
              if (columnIndex !== path.columnIndex) {
                return column;
              }

              return {
                ...column,
                children: column.children.filter((_, i) => i !== path.contentIndex),
              };
            }),
          };
        }),
      };
    }));
  }

  if (path.columnIndex !== undefined && path.contentIndex === undefined) {
    return changed(mapSections(content, (section, sectionIndex) => {
      if (sectionIndex !== path.sectionIndex) {
        return section;
      }

      return {
        ...section,
        children: section.children.map((row, rowIndex) => {
          if (rowIndex !== path.rowIndex) {
            return row;
          }

          const columns = row.children.filter((_, i) => i !== path.columnIndex);
          return rowWithRedistributedColumnWidths({ ...row, children: columns });
        }),
      };
    }));
  }

  if (path.rowIndex !== undefined && path.columnIndex === undefined) {
    return changed(mapSections(content, (section, sectionIndex) => {
      if (sectionIndex !== path.sectionIndex) {
        return section;
      }

      const rows = section.children.filter((_, i) => i !== path.rowIndex);
      return { ...section, children: rows };
    }));
  }

  const body = content.body.filter((_, i) => i !== path.sectionIndex);
  return changed({ ...content, body });
}

function parentPath(path: BlockPath): BlockPath | null {
  if (path.contentIndex !== undefined) {
    return {
      sectionIndex: path.sectionIndex,
      rowIndex: path.rowIndex,
      columnIndex: path.columnIndex,
    };
  }
  if (path.columnIndex !== undefined) {
    return { sectionIndex: path.sectionIndex, rowIndex: path.rowIndex };
  }
  if (path.rowIndex !== undefined) {
    return { sectionIndex: path.sectionIndex };
  }
  return null;
}

/**
 * Removing the only column takes its row with it, and the only row takes its
 * section. Returns null when that would empty the template body.
 */
function resolveRemovalPath(
  content: TemplateContentData,
  path: BlockPath,
): BlockPath | null {
  if (path.contentIndex !== undefined) {
    return path;
  }

  let current: BlockPath | null = path;
  while (current) {
    const position = siblingPositionAt(content, current);
    if (!position) {
      return null;
    }
    if (position.count > 1) {
      return current;
    }
    current = parentPath(current);
  }
  return null;
}

export function canRemoveBlock(
  content: TemplateContentData,
  blockId: string,
): boolean {
  const found = findBlock(content, blockId);
  return found !== undefined && resolveRemovalPath(content, found.path) !== null;
}
