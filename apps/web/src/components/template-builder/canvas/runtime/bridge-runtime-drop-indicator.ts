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

  function positionDropIndicator(left, top, width) {
    positionDropIndicatorHorizontal(left, top, width);
  }

  function showBodySectionDropIndicator(target, excludeBlockId) {
    var sections = filterDraggedSibling(getSectionsInBody(), excludeBlockId);
    if (sections.length === 0) {
      var body = document.querySelector("[data-canvas-body]");
      if (!body) {
        hideDropIndicator();
        return;
      }
      var bodyRect = body.getBoundingClientRect();
      positionDropIndicator(
        bodyRect.left + window.scrollX,
        bodyRect.top + window.scrollY,
        bodyRect.width,
      );
      return;
    }

    if (target.index >= sections.length) {
      var lastSection = sections[sections.length - 1];
      var lastRect = lastSection.getBoundingClientRect();
      positionDropIndicator(
        lastRect.left + window.scrollX,
        lastRect.bottom + window.scrollY,
        lastRect.width,
      );
      return;
    }

    var nextSection = sections[target.index];
    var nextRect = nextSection.getBoundingClientRect();
    positionDropIndicator(
      nextRect.left + window.scrollX,
      nextRect.top + window.scrollY - 1,
      nextRect.width,
    );
  }

  function showSectionRowDropIndicator(target, excludeBlockId) {
    var section = findBlockElement(target.sectionId);
    if (!section) {
      hideDropIndicator();
      return;
    }

    var rows = filterDraggedSibling(getRowsInSection(section), excludeBlockId);
    if (rows.length === 0) {
      var placeholder = section.querySelector("[data-canvas-empty-placeholder]");
      var anchor = placeholder || section;
      var sectionRect = anchor.getBoundingClientRect();
      positionDropIndicator(
        sectionRect.left + window.scrollX,
        sectionRect.top + window.scrollY + Math.max(0, sectionRect.height / 2 - 1),
        sectionRect.width,
      );
      return;
    }

    if (target.index >= rows.length) {
      var lastRow = rows[rows.length - 1];
      var lastRect = lastRow.getBoundingClientRect();
      positionDropIndicator(
        lastRect.left + window.scrollX,
        lastRect.bottom + window.scrollY,
        lastRect.width,
      );
      return;
    }

    var nextRow = rows[target.index];
    var nextRect = nextRow.getBoundingClientRect();
    positionDropIndicator(
      nextRect.left + window.scrollX,
      nextRect.top + window.scrollY - 1,
      nextRect.width,
    );
  }

  function showRowColumnDropIndicator(target, excludeBlockId) {
    var row = findBlockElement(target.rowId);
    if (!row) {
      hideDropIndicator();
      return;
    }

    var columns = filterDraggedSibling(getColumnsInRow(row), excludeBlockId);
    if (columns.length === 0) {
      var placeholder = row.querySelector("[data-canvas-empty-placeholder]");
      var anchor = placeholder || row;
      var rowRect = anchor.getBoundingClientRect();
      positionDropIndicatorVerticalBar(
        rowRect.left + window.scrollX + Math.max(0, rowRect.width / 2 - 1),
        rowRect.top + window.scrollY,
        rowRect.height,
      );
      return;
    }

    if (target.index >= columns.length) {
      var lastColumn = columns[columns.length - 1];
      var lastRect = lastColumn.getBoundingClientRect();
      positionDropIndicatorVerticalBar(
        lastRect.right + window.scrollX,
        lastRect.top + window.scrollY,
        lastRect.height,
      );
      return;
    }

    var nextColumn = columns[target.index];
    var nextRect = nextColumn.getBoundingClientRect();
    positionDropIndicatorVerticalBar(
      nextRect.left + window.scrollX - 1,
      nextRect.top + window.scrollY,
      nextRect.height,
    );
  }

  function showDropIndicator(target) {
    if (!target) {
      hideDropIndicator();
      return;
    }

    if (target.kind === "column") {
      showColumnContentDropIndicator(target, dragBlockId);
      return;
    }

    if (target.kind === "body") {
      showBodySectionDropIndicator(target, dragBlockId);
      return;
    }

    if (target.kind === "section") {
      showSectionRowDropIndicator(target, dragBlockId);
      return;
    }

    if (target.kind === "row") {
      showRowColumnDropIndicator(target, dragBlockId);
    }
  }

  function showColumnContentDropIndicator(target, excludeBlockId) {
    var column = findBlockElement(target.columnId);
    if (!column) {
      hideDropIndicator();
      return;
    }

    var blocks = filterDraggedSibling(getContentBlocksInColumn(column), excludeBlockId);
    if (blocks.length === 0) {
      var placeholder = column.querySelector("[data-canvas-empty-placeholder]");
      var anchor = placeholder || column;
      var rect = anchor.getBoundingClientRect();
      positionDropIndicator(
        rect.left + window.scrollX,
        rect.top + window.scrollY + Math.max(0, rect.height / 2 - 1),
        rect.width,
      );
      return;
    }

    if (target.index >= blocks.length) {
      var lastBlock = blocks[blocks.length - 1];
      var lastRect = lastBlock.getBoundingClientRect();
      positionDropIndicator(
        lastRect.left + window.scrollX,
        lastRect.bottom + window.scrollY,
        lastRect.width,
      );
      return;
    }

    var nextBlock = blocks[target.index];
    var nextRect = nextBlock.getBoundingClientRect();
    positionDropIndicator(
      nextRect.left + window.scrollX,
      nextRect.top + window.scrollY - 1,
      nextRect.width,
    );
  }
`;
}
