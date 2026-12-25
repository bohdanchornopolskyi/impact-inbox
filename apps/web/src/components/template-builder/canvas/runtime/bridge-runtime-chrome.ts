export function getCanvasBridgeChromeRuntime(): string {
  return `
  function ensureLayer() {
    if (layer) {
      return;
    }
    layer = document.createElement("div");
    layer.id = "canvas-bridge-layer";
    hoverFrame = document.createElement("div");
    hoverFrame.className = "canvas-bridge-frame canvas-bridge-hover";
    hoverTag = document.createElement("div");
    hoverTag.className = "canvas-bridge-type-tag canvas-bridge-type-tag-hover";
    hoverFrame.appendChild(hoverTag);
    selectionFrame = document.createElement("div");
    selectionFrame.className = "canvas-bridge-frame canvas-bridge-selected";
    selectionTag = document.createElement("div");
    selectionTag.className = "canvas-bridge-type-tag canvas-bridge-type-tag-selected";
    selectionFrame.appendChild(selectionTag);
    dropIndicator = document.createElement("div");
    dropIndicator.className = "canvas-bridge-drop-indicator";
    var dropDot = document.createElement("div");
    dropDot.className = "canvas-bridge-drop-dot";
    var dropLine = document.createElement("div");
    dropLine.className = "canvas-bridge-drop-line";
    dropIndicator.appendChild(dropDot);
    dropIndicator.appendChild(dropLine);
    toolbar = document.createElement("div");
    toolbar.className = "canvas-bridge-toolbar";
    toolbarLabel = document.createElement("span");
    toolbarLabel.className = "canvas-bridge-label";
    toolbarActions = document.createElement("span");
    toolbarActions.className = "canvas-bridge-actions";
    toolbar.appendChild(toolbarLabel);
    toolbar.appendChild(toolbarActions);
    layer.appendChild(hoverFrame);
    layer.appendChild(selectionFrame);
    layer.appendChild(dropIndicator);
    layer.appendChild(toolbar);
    document.body.appendChild(layer);
  }

  function hideFrame(frame) {
    frame.style.display = "none";
  }

  function hideToolbar() {
    toolbar.style.display = "none";
  }

  function positionFrame(frame, element) {
    var rect = element.getBoundingClientRect();
    frame.style.display = "block";
    frame.style.top = rect.top + window.scrollY + "px";
    frame.style.left = rect.left + window.scrollX + "px";
    frame.style.width = rect.width + "px";
    frame.style.height = rect.height + "px";
  }

  function resolveBlockLabel(element) {
    var block = element.closest("[data-block-id]");
    return block ? block.getAttribute("data-block-label") || "" : "";
  }

  function resolveLabel(element, label) {
    if (label) {
      return label;
    }
    return element.getAttribute("data-block-label") || resolveBlockLabel(element);
  }

  function setTypeTag(tag, element, label) {
    if (!tag) {
      return;
    }
    var text = resolveLabel(element, label);
    tag.textContent = text;
    tag.style.display = text ? "block" : "none";
  }

  function positionToolbar(element, label) {
    if (!toolbar || !toolbarLabel) {
      return;
    }

    if (dragPointer || isDragSession) {
      return;
    }

    var resolvedLabel = resolveLabel(element, label);
    toolbarLabel.textContent = resolvedLabel;
    rebuildToolbarActions(element);

    if (!canEdit || !toolbarActions || toolbarActions.childElementCount === 0) {
      hideToolbar();
      return;
    }

    toolbar.style.display = "flex";
    var gutterGap = 12;
    var anchor = document.querySelector("[data-canvas-body]") || element;
    var maxLeft =
      document.documentElement.clientWidth - toolbar.offsetWidth - gutterGap;
    var left = Math.min(anchor.getBoundingClientRect().right + gutterGap, maxLeft);
    var maxTop =
      Math.max(document.body.offsetHeight, window.innerHeight) -
      toolbar.offsetHeight;
    var top = element.getBoundingClientRect().top + window.scrollY;
    toolbar.style.top = Math.max(0, Math.min(top, maxTop)) + "px";
    toolbar.style.left = left + window.scrollX + "px";
  }

  function findBlockElement(blockId) {
    if (!blockId) {
      return null;
    }
    return document.querySelector('[data-block-id="' + blockId + '"]');
  }

  function updatePositions() {
    if (hoveredBlock && hoveredBlock.getAttribute("data-block-id") !== selectedBlockId) {
      var hoverChrome = resolveChromeElement(hoveredBlock);
      positionFrame(hoverFrame, hoverChrome);
      setTypeTag(hoverTag, hoverChrome);
    } else {
      hideFrame(hoverFrame);
    }

    if (!selectedBlockId) {
      hideFrame(selectionFrame);
      hideToolbar();
      return;
    }

    var selected = findBlockElement(selectedBlockId);
    if (!selected) {
      hideFrame(selectionFrame);
      hideToolbar();
      return;
    }

    var selectedChrome = resolveChromeElement(selected);
    positionFrame(selectionFrame, selectedChrome);
    setTypeTag(
      selectionTag,
      selectedChrome,
      toolbarLabel ? toolbarLabel.textContent || null : null,
    );
    positionToolbar(
      selectedChrome,
      toolbarLabel ? toolbarLabel.textContent || null : null,
    );
  }

  function reportContentHeight() {
    var height = Math.ceil(document.body.getBoundingClientRect().height);
    // Shrinking before images load would clamp the outer scroll position.
    if (document.readyState !== "complete" && height <= window.innerHeight) {
      return;
    }
    window.parent.postMessage(
      { type: "canvas-content-height", height: height },
      "*",
    );
  }

  function reportSelectionRect() {
    var selected = findBlockElement(selectedBlockId);
    if (!selected) {
      return;
    }
    var rect = resolveChromeElement(selected).getBoundingClientRect();
    window.parent.postMessage(
      { type: "canvas-selection-rect", top: rect.top, bottom: rect.bottom },
      "*",
    );
  }

  function observeSelectedBlock(element) {
    if (!window.ResizeObserver) {
      return;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
    }
    resizeObserver = new ResizeObserver(function () {
      updatePositions();
    });
    resizeObserver.observe(element);
  }

  function clearHover() {
    hoveredBlock = null;
    hideFrame(hoverFrame);
  }

  function setHover(element) {
    if (!element) {
      clearHover();
      return;
    }
    var blockId = element.getAttribute("data-block-id");
    if (!blockId || blockId === selectedBlockId) {
      clearHover();
      return;
    }
    hoveredBlock = element;
    ensureLayer();
    var hoverChrome = resolveChromeElement(element);
    positionFrame(hoverFrame, hoverChrome);
    setTypeTag(hoverTag, hoverChrome);
  }

  function applySelection(blockId, label) {
    if (blockId !== selectedBlockId && editingElement) {
      commitEdit();
    }

    if (dragPointer && blockId !== dragPointer.blockId) {
      abortDragPointerSession();
    }

    selectedBlockId = blockId;
    ensureLayer();

    if (!blockId) {
      hideFrame(selectionFrame);
      hideToolbar();
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      updatePositions();
      return;
    }

    var target = findBlockElement(blockId);
    if (!target) {
      hideFrame(selectionFrame);
      hideToolbar();
      updatePositions();
      return;
    }

    if (hoveredBlock && hoveredBlock.getAttribute("data-block-id") === blockId) {
      clearHover();
    }

    var chrome = resolveChromeElement(target);
    positionFrame(selectionFrame, chrome);
    setTypeTag(selectionTag, chrome, label || null);
    positionToolbar(chrome, label || null);
    observeSelectedBlock(chrome);
    reportRichtextFormatStateForBlock(blockId);
  }

  document.addEventListener(
    "mouseover",
    function (event) {
      var element = resolveElement(event.target);
      if (!element) {
        clearHover();
        return;
      }
      var block = element.closest("[data-block-id]");
      if (!block) {
        clearHover();
        return;
      }
      setHover(block);
    },
    true,
  );

  document.addEventListener(
    "mousemove",
    function (event) {
      if (isDragSession || editingElement) {
        if (editingElement) {
          clearDropTarget();
        }
        return;
      }
      notifyParentDropTarget(resolveDropTarget(event.clientX, event.clientY), false);
    },
    true,
  );

  document.body.addEventListener("mouseleave", function () {
    clearDropTarget();
  });
`;
}
