export function getCanvasBridgeDropIndicatorRuntime(): string {
  return `
  function hideDropIndicator() {
    if (!dropIndicator) {
      return;
    }
    dropIndicator.style.display = "none";
  }

  function positionDropIndicatorHorizontal(left, top, width) {
    if (!dropIndicator) {
      return;
    }
    dropIndicator.classList.remove("canvas-bridge-drop-indicator-vertical");
    dropIndicator.style.display = "flex";
    dropIndicator.style.width = width + "px";
    dropIndicator.style.height = "14px";
    dropIndicator.style.top = top - 6 + "px";
    dropIndicator.style.left = left + "px";
  }

  function positionDropIndicatorVerticalBar(left, top, height) {
    if (!dropIndicator) {
      return;
    }
    dropIndicator.classList.add("canvas-bridge-drop-indicator-vertical");
    dropIndicator.style.display = "flex";
    dropIndicator.style.width = "14px";
    dropIndicator.style.height = height + "px";
    dropIndicator.style.top = top + "px";
    dropIndicator.style.left = left - 6 + "px";
  }

  function positionDropIndicatorAtRect(rect, offset, isVerticalBar) {
    var left = rect.left + window.scrollX;
    var top = rect.top + window.scrollY;
    if (isVerticalBar) {
      positionDropIndicatorVerticalBar(left + offset, top, rect.height);
    } else {
      positionDropIndicatorHorizontal(left, top + offset, rect.width);
    }
  }

  function showListDropIndicator(container, items, index, isVerticalBar) {
    var isEmpty = items.length === 0;
    var isAtEnd = index >= items.length;
    var anchor = isEmpty
      ? container.querySelector("[data-canvas-empty-placeholder]") || container
      : items[isAtEnd ? items.length - 1 : index];
    var rect = anchor.getBoundingClientRect();
    var size = isVerticalBar ? rect.width : rect.height;
    var offset = isEmpty ? Math.max(0, size / 2 - 1) : isAtEnd ? size : -1;
    positionDropIndicatorAtRect(rect, offset, isVerticalBar);
  }

  function showBodySectionDropIndicator(index) {
    var body = document.querySelector("[data-canvas-body]");
    if (!body) {
      hideDropIndicator();
      return;
    }

    var sections = filterDraggedSibling(getSectionsInBody(), dragBlockId);
    if (sections.length === 0) {
      positionDropIndicatorAtRect(body.getBoundingClientRect(), 0, false);
      return;
    }
    showListDropIndicator(body, sections, index, false);
  }

  function showContainerDropIndicator(containerId, getItems, index, isVerticalBar) {
    var container = findBlockElement(containerId);
    if (!container) {
      hideDropIndicator();
      return;
    }
    var items = filterDraggedSibling(getItems(container), dragBlockId);
    showListDropIndicator(container, items, index, isVerticalBar);
  }

  function showRowColumnDropIndicator(target) {
    showContainerDropIndicator(target.rowId, getColumnsInRow, target.index, true);
  }

  function showDropIndicator(target) {
    if (target.kind === "column") {
      showContainerDropIndicator(
        target.columnId,
        getContentBlocksInColumn,
        target.index,
        false,
      );
    } else if (target.kind === "body") {
      showBodySectionDropIndicator(target.index);
    } else if (target.kind === "section") {
      showContainerDropIndicator(
        target.sectionId,
        getRowsInSection,
        target.index,
        false,
      );
    } else if (target.kind === "row") {
      showRowColumnDropIndicator(target);
    }
  }
`;
}
