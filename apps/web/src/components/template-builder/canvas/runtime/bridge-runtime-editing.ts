export function getCanvasBridgeEditingRuntime(): string {
  return `
  function isStarterText(block, element) {
    var starter = starterTexts[block.getAttribute("data-block-type")];
    return Boolean(starter) && (element.textContent || "").trim() === starter;
  }

  function flushRichtextSync() {
    if (!isRichtextEditing() || !editingElement || !editingBlockId) {
      return;
    }
    var prop = editingElement.getAttribute("data-editable-prop");
    if (!prop) {
      return;
    }
    window.parent.postMessage(
      {
        type: "block-edit-sync",
        blockId: editingBlockId,
        prop: prop,
        value: editingElement.innerHTML,
      },
      "*",
    );
  }

  function syncRichtextHtml() {
    if (syncTimer) {
      clearTimeout(syncTimer);
    }
    syncTimer = setTimeout(function () {
      syncTimer = null;
      flushRichtextSync();
    }, 200);
  }

  function onRichtextInput() {
    syncRichtextHtml();
  }

  function onRichtextBlur(event) {
    if (editingKind !== "richtext" || !editingElement || linkFieldOpen) {
      return;
    }
    var related = event.relatedTarget;
    if (related && editingElement.contains(related)) {
      return;
    }
    commitEdit();
  }

  function onEditKeydown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      if (
        editingKind === "richtext" &&
        editingElement.innerHTML !== editingSnapshotHtml
      ) {
        commitEdit();
      } else {
        cancelEditing();
      }
      return;
    }
    if (editingKind === "richtext") {
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      editingElement.blur();
    }
  }

  function teardownEditing() {
    if (!editingElement) {
      return;
    }
    editingElement.removeEventListener("keydown", onEditKeydown);
    editingElement.removeEventListener("blur", onEditBlur);
    editingElement.removeEventListener("blur", onRichtextBlur);
    editingElement.removeEventListener("input", onRichtextInput);
    document.removeEventListener("selectionchange", onSelectionChange);
    // Chrome fires blur synchronously here, so the blur listeners must already be gone.
    editingElement.contentEditable = "false";
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
    disableBlockLinks();
    linkFieldOpen = false;
    editingElement = null;
    editingBlockId = null;
    editingKind = null;
    editingSnapshotHtml = null;
    savedRange = null;
  }

  function commitEdit() {
    if (!editingElement || !editingBlockId) {
      return;
    }

    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
      flushRichtextSync();
    }

    var prop = editingElement.getAttribute("data-editable-prop");
    var value =
      editingKind === "richtext"
        ? editingElement.innerHTML
        : editingElement.textContent || "";
    var blockId = editingBlockId;
    var wasRichtext = editingKind === "richtext";
    teardownEditing();

    if (prop) {
      window.parent.postMessage(
        { type: "block-edit-commit", blockId: blockId, prop: prop, value: value },
        "*",
      );
    }

    if (wasRichtext && blockId === selectedBlockId) {
      reportRichtextFormatStateForBlock(blockId);
    }
  }

  function cancelEditing() {
    if (!editingElement || !editingBlockId) {
      return;
    }
    if (editingSnapshotHtml !== null) {
      editingElement.innerHTML = editingSnapshotHtml;
    }
    var blockId = editingBlockId;
    teardownEditing();
    window.parent.postMessage(
      { type: "block-edit-cancel", blockId: blockId },
      "*",
    );
  }

  function onEditBlur() {
    commitEdit();
  }

  function startEdit(element) {
    if (!canEdit || editingElement) {
      return;
    }

    abortDragPointerSession();

    var block = element.closest("[data-block-id]");
    if (!block) {
      return;
    }

    var blockId = block.getAttribute("data-block-id");
    if (!blockId) {
      return;
    }

    if (!element.getAttribute("data-editable-prop")) {
      element.setAttribute("data-editable-prop", "text");
    }

    editingElement = element;
    editingBlockId = blockId;
    editingKind = "plain";
    editingSnapshotHtml = element.innerHTML;
    applySelection(blockId, null);
    element.contentEditable = "true";
    element.addEventListener("blur", onEditBlur);
    element.addEventListener("keydown", onEditKeydown);
    element.focus();

    var range = document.createRange();
    range.selectNodeContents(element);
    if (!isStarterText(block, element)) {
      range.collapse(false);
    }
    var selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }

    window.parent.postMessage(
      { type: "block-edit-start", blockId: blockId, editKind: "plain" },
      "*",
    );
  }

  function startRichtextEdit(block) {
    if (!canEdit || editingElement) {
      return;
    }

    abortDragPointerSession();

    var blockId = block.getAttribute("data-block-id");
    if (!blockId) {
      return;
    }

    var element = resolveChromeElement(block);
    if (!element) {
      return;
    }

    if (!element.getAttribute("data-editable-prop")) {
      element.setAttribute("data-editable-prop", "html");
    }

    editingElement = element;
    editingBlockId = blockId;
    editingKind = "richtext";
    enableBlockLinks(element);
    editingSnapshotHtml = element.innerHTML;
    applySelection(blockId, block.getAttribute("data-block-label"));
    element.contentEditable = "true";
    element.addEventListener("keydown", onEditKeydown);
    element.addEventListener("blur", onRichtextBlur);
    element.addEventListener("input", onRichtextInput);
    document.addEventListener("selectionchange", onSelectionChange);
    element.focus();
    if (isStarterText(block, element)) {
      selectContents(element);
    }
    saveSelection();
    reportRichtextFormatState();

    window.parent.postMessage(
      { type: "block-edit-start", blockId: blockId, editKind: "richtext" },
      "*",
    );
  }
`;
}
