import type { TemplateContentData } from "../../schemas/template/content";
import type { TreeMutationResult } from "./edit";
import type { BlockPath } from "./find";
import { unchanged, changed, removeAt } from "./edit";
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

  return changed(removeAt(content, path));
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
