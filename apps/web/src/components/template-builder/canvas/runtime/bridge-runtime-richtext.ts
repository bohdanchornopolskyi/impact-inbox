export function getCanvasBridgeRichtextRuntime(): string {
  return `
  function isRichtextEditing() {
    return editingKind === "richtext";
  }

  function saveSelection() {
    if (!editingElement) {
      return;
    }
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      return;
    }
    var range = sel.getRangeAt(0);
    if (editingElement.contains(range.commonAncestorContainer)) {
      savedRange = range.cloneRange();
    }
  }

  function restoreSelection() {
    if (!savedRange) {
      return;
    }
    var sel = window.getSelection();
    if (!sel) {
      return;
    }
    sel.removeAllRanges();
    sel.addRange(savedRange);
  }

  function selectContents(node) {
    var sel = window.getSelection();
    if (!sel) {
      return;
    }
    var range = document.createRange();
    range.selectNodeContents(node);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function resolveHeadingTag() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editingElement) {
      return "p";
    }
    var node = sel.anchorNode;
    if (!node) {
      return "p";
    }
    var el = node.nodeType === 3 ? node.parentElement : node;
    while (el && el !== editingElement) {
      var tag = el.tagName ? el.tagName.toLowerCase() : "";
      if (
        tag === "h1" ||
        tag === "h2" ||
        tag === "h3" ||
        tag === "h4" ||
        tag === "h5" ||
        tag === "h6"
      ) {
        return tag;
      }
      if (tag === "p" || tag === "div") {
        return "p";
      }
      el = el.parentElement;
    }
    return "p";
  }

  function postRichtextFormatState(blockId, state) {
    window.parent.postMessage(
      { type: "richtext-format-state", blockId: blockId, state: state },
      "*",
    );
  }

  function measureRichtextFormatState(richtextEl) {
    var bold = false;
    var italic = false;
    var underline = false;
    var heading = "p";
    var walker = document.createTreeWalker(
      richtextEl,
      NodeFilter.SHOW_TEXT,
      null,
    );
    var textNode = walker.nextNode();
    if (textNode) {
      var el = textNode.parentElement;
      while (el && el !== richtextEl) {
        var tag = el.tagName ? el.tagName.toUpperCase() : "";
        if (tag === "STRONG" || tag === "B") {
          bold = true;
        }
        if (tag === "EM" || tag === "I") {
          italic = true;
        }
        if (tag === "U") {
          underline = true;
        }
        el = el.parentElement;
      }
    }
    var block = richtextEl.querySelector("h1,h2,h3,h4,h5,h6");
    if (block) {
      heading = block.tagName.toLowerCase();
    }
    return { bold: bold, italic: italic, underline: underline, heading: heading };
  }

  function reportRichtextFormatStateForBlock(blockId) {
    if (isRichtextEditing()) {
      return;
    }
    var block = findBlockElement(blockId);
    if (!block || !isRichtextEditableBlock(block)) {
      return;
    }
    var richtext = block.querySelector("[data-editable-kind=richtext]");
    if (!richtext) {
      return;
    }
    postRichtextFormatState(blockId, measureRichtextFormatState(richtext));
  }

  function reportRichtextFormatState() {
    if (!isRichtextEditing() || !editingBlockId) {
      return;
    }
    postRichtextFormatState(editingBlockId, {
      bold: document.queryCommandState("bold"),
      italic: document.queryCommandState("italic"),
      underline: document.queryCommandState("underline"),
      heading: resolveHeadingTag(),
    });
  }

  function onSelectionChange() {
    if (!isRichtextEditing()) {
      return;
    }
    saveSelection();
    reportRichtextFormatState();
  }

  function ensureRichtextEditing(blockId) {
    if (isRichtextEditing()) {
      if (editingBlockId === blockId) {
        return true;
      }
      commitEdit();
    }
    var block = findBlockElement(blockId);
    if (!block) {
      return false;
    }
    startRichtextEdit(block);
    return !!editingElement;
  }

  function focusRichtextForCommand() {
    if (!editingElement) {
      return;
    }
    linkFieldOpen = false;
    editingElement.focus();
    if (!savedRange) {
      selectContents(editingElement);
      saveSelection();
      return;
    }
    restoreSelection();
  }

  function findSelectedLink() {
    if (!savedRange) {
      return null;
    }
    var links = editingElement.querySelectorAll("a[href]");
    for (var i = 0; i < links.length; i += 1) {
      if (savedRange.intersectsNode(links[i])) {
        return links[i];
      }
    }
    return null;
  }

  function postLinkField(href) {
    window.parent.postMessage(
      { type: "richtext-link-field", blockId: editingBlockId, href: href },
      "*",
    );
  }

  function openLinkField(blockId) {
    if (!ensureRichtextEditing(blockId)) {
      return;
    }
    focusRichtextForCommand();
    var link = findSelectedLink();
    if (link && savedRange.collapsed) {
      selectContents(link);
      saveSelection();
    }
    linkFieldOpen = true;
    postLinkField(link ? link.getAttribute("href") : "");
  }

  function closeLinkField() {
    if (linkFieldOpen) {
      focusRichtextForCommand();
    }
  }

  function dismissLinkField() {
    if (linkFieldOpen) {
      linkFieldOpen = false;
      postLinkField(null);
    }
  }

  function findRichtextBlockElement(node) {
    if (!node || !editingElement) {
      return null;
    }
    var el = node.nodeType === 3 ? node.parentElement : node;
    var blockTags = ["p", "h1", "h2", "h3", "h4", "h5", "h6", "div"];
    if (el === editingElement) {
      var sel = window.getSelection();
      var child = null;
      if (sel && sel.rangeCount > 0) {
        var offset = sel.getRangeAt(0).startOffset;
        child =
          editingElement.childNodes[offset] ||
          editingElement.childNodes[offset - 1] ||
          editingElement.firstChild;
      } else {
        child = editingElement.firstChild;
      }
      el = child && child.nodeType === 3 ? child.parentElement : child;
    }
    while (el && el !== editingElement) {
      var tag = el.tagName ? el.tagName.toLowerCase() : "";
      if (blockTags.indexOf(tag) >= 0) {
        return el;
      }
      el = el.parentElement;
    }
    return null;
  }

  function applyRichtextCommand(command, value, blockId) {
    if (!ensureRichtextEditing(blockId)) {
      return;
    }
    focusRichtextForCommand();
    try {
      document.execCommand("styleWithCSS", false, "false");
    } catch (e) {}
    document.execCommand(command, false, value);
    saveSelection();
    reportRichtextFormatState();
    syncRichtextHtml();
  }

  function applyRichtextHeading(tag, blockId) {
    if (!ensureRichtextEditing(blockId)) {
      return;
    }
    focusRichtextForCommand();

    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      return;
    }

    var block = findRichtextBlockElement(sel.anchorNode);
    if (block && block.parentElement) {
      var currentTag = block.tagName.toLowerCase();
      var normalizedCurrent = currentTag === "div" ? "p" : currentTag;
      if (normalizedCurrent !== tag) {
        var replacement = document.createElement(tag);
        replacement.innerHTML = block.innerHTML;
        if (tag !== "p" && richtextHeadingStyles[tag]) {
          replacement.setAttribute("style", richtextHeadingStyles[tag]);
        } else {
          replacement.style.margin = "0";
        }
        block.parentElement.replaceChild(replacement, block);
        var range = document.createRange();
        range.selectNodeContents(replacement);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
        saveSelection();
        reportRichtextFormatState();
        syncRichtextHtml();
        return;
      }
      reportRichtextFormatState();
      return;
    }

    document.execCommand("formatBlock", false, tag === "p" ? "<p>" : "<" + tag + ">");
    saveSelection();
    reportRichtextFormatState();
    syncRichtextHtml();
  }
`;
}
