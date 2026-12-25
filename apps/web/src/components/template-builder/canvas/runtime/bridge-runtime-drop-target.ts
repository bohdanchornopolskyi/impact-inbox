export function getCanvasBridgeDropTargetRuntime(): string {
  return `
  function getVerticalBounds(elements) {
    var bounds = [];
    for (var i = 0; i < elements.length; i += 1) {
      var rect = elements[i].getBoundingClientRect();
      bounds.push({ start: rect.top, end: rect.bottom });
    }
    return bounds;
  }

  function getHorizontalBounds(elements) {
    var bounds = [];
    for (var i = 0; i < elements.length; i += 1) {
      var rect = elements[i].getBoundingClientRect();
      bounds.push({ start: rect.left, end: rect.right });
    }
    return bounds;
  }

  function getContentBlocksInColumn(columnEl) {
    var blocks = [];
    var children = columnEl.children;
    for (var i = 0; i < children.length; i += 1) {
      var child = children[i];
      if (
        child.hasAttribute("data-block-id") &&
        !child.hasAttribute("data-layout-role")
      ) {
        blocks.push(child);
      }
    }
    return blocks;
  }

  function getSectionsInBody() {
    var body = document.querySelector("[data-canvas-body]");
    if (!body) {
      return [];
    }
    return Array.prototype.slice.call(
      body.querySelectorAll('[data-layout-role="section"]'),
    );
  }

  function getRowsInSection(sectionEl) {
    return Array.prototype.slice.call(
      sectionEl.querySelectorAll('[data-layout-role="row"]'),
    );
  }

  function getColumnsInRow(rowEl) {
    return Array.prototype.slice.call(
      rowEl.querySelectorAll('[data-layout-role="column"]'),
    );
  }

  function dropTargetsEqual(left, right) {
    if (left === right) {
      return true;
    }
    if (!left || !right) {
      return false;
    }
    if (left.kind !== right.kind || left.index !== right.index) {
      return false;
    }
    if (left.kind === "body") {
      return right.kind === "body";
    }
    if (left.kind === "section") {
      return right.kind === "section" && right.sectionId === left.sectionId;
    }
    if (left.kind === "row") {
      return right.kind === "row" && right.rowId === left.rowId;
    }
    if (left.kind === "column") {
      return right.kind === "column" && right.columnId === left.columnId;
    }
    return false;
  }

  function resolveColumnContentTarget(columnEl, clientY, excludeBlockId) {
    var columnId = columnEl.getAttribute("data-block-id");
    if (!columnId) {
      return null;
    }
    var contentBlocks = getContentBlocksInColumn(columnEl);
    if (contentBlocks.length === 0) {
      return { kind: "column", columnId: columnId, index: 0 };
    }
    var siblings = [];
    for (var i = 0; i < contentBlocks.length; i += 1) {
      var blockEl = contentBlocks[i];
      var rect = blockEl.getBoundingClientRect();
      siblings.push({
        id: blockEl.getAttribute("data-block-id") || "",
        start: rect.top,
        end: rect.bottom,
      });
    }
    var index = resolveInsertionIndexExcludingSibling(
      clientY,
      siblings,
      excludeBlockId,
    );
    return { kind: "column", columnId: columnId, index: index };
  }

  function resolveDropTarget(clientX, clientY) {
    var body = document.querySelector("[data-canvas-body]");
    if (!body) {
      return null;
    }

    var hit = document.elementFromPoint(clientX, clientY);
    if (!hit || !body.contains(hit)) {
      return null;
    }

    var contentBlock = hit.closest("[data-block-id]:not([data-layout-role])");
    if (contentBlock && body.contains(contentBlock)) {
      var contentColumn = contentBlock.closest('[data-layout-role="column"]');
      if (!contentColumn) {
        return null;
      }
      return resolveColumnContentTarget(contentColumn, clientY);
    }

    var column = hit.closest('[data-layout-role="column"]');
    if (column && body.contains(column)) {
      return resolveColumnContentTarget(column, clientY);
    }

    var row = hit.closest('[data-layout-role="row"]');
    if (row && body.contains(row)) {
      var rowId = row.getAttribute("data-block-id");
      if (!rowId) {
        return null;
      }
      var columns = getColumnsInRow(row);
      var columnIndex = resolveInsertionIndex(clientX, getHorizontalBounds(columns));
      return { kind: "row", rowId: rowId, index: columnIndex };
    }

    var section = hit.closest('[data-layout-role="section"]');
    if (section && body.contains(section)) {
      var sectionId = section.getAttribute("data-block-id");
      if (!sectionId) {
        return null;
      }
      var rows = getRowsInSection(section);
      var rowIndex = resolveInsertionIndex(clientY, getVerticalBounds(rows));
      return { kind: "section", sectionId: sectionId, index: rowIndex };
    }

    var sections = getSectionsInBody();
    if (sections.length === 0) {
      return { kind: "body", index: 0 };
    }
    var sectionIndex = resolveInsertionIndex(clientY, getVerticalBounds(sections));
    return { kind: "body", index: sectionIndex };
  }

  function sanitizeTargetForDrag(target) {
    if (target && dragKind && !isDragKindValidForTargetKind(dragKind, target)) {
      return null;
    }
    return target;
  }

  function filterDraggedSibling(elements, excludeBlockId) {
    if (!excludeBlockId) {
      return elements;
    }
    return elements.filter(function (element) {
      return element.getAttribute("data-block-id") !== excludeBlockId;
    });
  }

  function resolveBodySectionTarget(clientY, excludeBlockId) {
    var sections = filterDraggedSibling(getSectionsInBody(), excludeBlockId);
    if (sections.length === 0) {
      return { kind: "body", index: 0 };
    }
    var index = resolveInsertionIndex(clientY, getVerticalBounds(sections));
    return { kind: "body", index: index };
  }

  function queryLayoutElements(role) {
    var body = document.querySelector("[data-canvas-body]");
    if (!body) {
      return [];
    }
    return Array.prototype.slice.call(
      body.querySelectorAll('[data-layout-role="' + role + '"]'),
    );
  }

  /**
   * The element under the pointer, or null when the pointer is over empty canvas
   * (the gap below the last section, the page background beside the content).
   */
  function layoutElementAtPoint(clientX, clientY, selector) {
    var body = document.querySelector("[data-canvas-body]");
    if (!body) {
      return null;
    }
    var hit = document.elementFromPoint(clientX, clientY);
    if (!hit || !body.contains(hit)) {
      return null;
    }
    var found = hit.closest(selector);
    return found && body.contains(found) ? found : null;
  }

  function resolveSectionRowTarget(clientX, clientY, excludeBlockId) {
    var section =
      layoutElementAtPoint(clientX, clientY, '[data-layout-role="section"]') ||
      nearestElement(queryLayoutElements("section"), clientX, clientY);
    if (!section) {
      return null;
    }

    var sectionId = section.getAttribute("data-block-id");
    if (!sectionId) {
      return null;
    }

    var rows = filterDraggedSibling(getRowsInSection(section), excludeBlockId);
    var index = resolveInsertionIndex(clientY, getVerticalBounds(rows));
    return { kind: "section", sectionId: sectionId, index: index };
  }

  function resolveRowColumnTarget(clientX, clientY, excludeBlockId) {
    var row =
      layoutElementAtPoint(clientX, clientY, '[data-layout-role="row"]') ||
      nearestElement(queryLayoutElements("row"), clientX, clientY);
    if (!row) {
      return null;
    }

    var rowId = row.getAttribute("data-block-id");
    if (!rowId) {
      return null;
    }

    var columns = filterDraggedSibling(getColumnsInRow(row), excludeBlockId);
    var index = resolveInsertionIndex(clientX, getHorizontalBounds(columns));
    return { kind: "row", rowId: rowId, index: index };
  }

  function resolveColumnContentTargetForDrag(clientX, clientY, excludeBlockId) {
    var contentBlock = layoutElementAtPoint(
      clientX,
      clientY,
      "[data-block-id]:not([data-layout-role])",
    );
    var column = contentBlock
      ? contentBlock.closest('[data-layout-role="column"]')
      : layoutElementAtPoint(clientX, clientY, '[data-layout-role="column"]');

    // Over empty canvas: use the closest column so the drop appends where the
    // pointer obviously means, rather than resolving to no target at all.
    if (!column) {
      column = nearestElement(queryLayoutElements("column"), clientX, clientY);
    }

    return column
      ? resolveColumnContentTarget(column, clientY, excludeBlockId)
      : null;
  }

  function resolveDropTargetForDrag(clientX, clientY) {
    if (!dragKind || clientX < 0 || clientY < 0) {
      return null;
    }

    var excludeBlockId = dragBlockId || null;

    if (dragKind === "content") {
      return resolveColumnContentTargetForDrag(clientX, clientY, excludeBlockId);
    }

    if (dragKind === "section") {
      return resolveBodySectionTarget(clientY, excludeBlockId);
    }

    if (dragKind === "row") {
      return resolveSectionRowTarget(clientX, clientY, excludeBlockId);
    }

    if (dragKind === "column") {
      return resolveRowColumnTarget(clientX, clientY, excludeBlockId);
    }

    return null;
  }
`;
}
