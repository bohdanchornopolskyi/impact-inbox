export function getCanvasBridgeToolbarRuntime(): string {
  return `
  function postBuilderShortcut(action) {
    window.parent.postMessage(
      { type: "builder-shortcut", action: action },
      "*",
    );
  }

  function createToolbarActionButton(label, svg, action, enabled) {
    var button = document.createElement("button");
    button.type = "button";
    button.className =
      action === "delete"
        ? "canvas-bridge-toolbar-btn canvas-bridge-toolbar-btn-danger"
        : "canvas-bridge-toolbar-btn";
    button.setAttribute("aria-label", label);
    button.title = label;
    button.disabled = enabled === false;
    button.innerHTML = svg;
    button.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      postBuilderShortcut(action);
    });
    return button;
  }

  function blockSiblings(block) {
    var role = block.getAttribute("data-layout-role");
    if (role === "section") {
      return getSectionsInBody();
    }
    var parentRole =
      role === "row" ? "section" : role === "column" ? "row" : "column";
    var parent =
      block.parentElement &&
      block.parentElement.closest('[data-layout-role="' + parentRole + '"]');
    if (!parent) {
      return [block];
    }
    if (role === "row") {
      return getRowsInSection(parent);
    }
    if (role === "column") {
      return getColumnsInRow(parent);
    }
    return getContentBlocksInColumn(parent);
  }

  function rebuildToolbarActions(block) {
    if (!toolbarActions) {
      return;
    }
    toolbarActions.innerHTML = "";
    if (!canEdit || !block) {
      return;
    }

    var siblings = blockSiblings(block);
    var index = siblings.indexOf(block);
    var isColumn = block.getAttribute("data-layout-role") === "column";
    var dragButton = document.createElement("button");
    dragButton.type = "button";
    dragButton.className = "canvas-bridge-toolbar-btn canvas-bridge-drag-handle";
    dragButton.setAttribute("aria-label", "Drag");
    dragButton.title = "Drag";
    dragButton.innerHTML = dragHandleSvg;
    dragButton.addEventListener("pointerdown", onDragHandlePointerDown);

    toolbarActions.appendChild(dragButton);
    toolbarActions.appendChild(
      createToolbarActionButton(
        isColumn ? "Move left" : "Move up",
        isColumn ? moveLeftSvg : moveUpSvg,
        "move-up",
        index > 0,
      ),
    );
    toolbarActions.appendChild(
      createToolbarActionButton(
        isColumn ? "Move right" : "Move down",
        isColumn ? moveRightSvg : moveDownSvg,
        "move-down",
        index >= 0 && index < siblings.length - 1,
      ),
    );
    toolbarActions.appendChild(
      createToolbarActionButton("Duplicate", duplicateSvg, "duplicate"),
    );
    toolbarActions.appendChild(
      createToolbarActionButton(
        "Delete",
        deleteSvg,
        "delete",
        canRemoveLayoutBlock(block),
      ),
    );
  }

  function canRemoveLayoutBlock(block) {
    var current = block;
    while (current && current.hasAttribute("data-layout-role")) {
      if (blockSiblings(current).length > 1) {
        return true;
      }
      var role = current.getAttribute("data-layout-role");
      if (role === "section") {
        return false;
      }
      var parentRole = role === "column" ? "row" : "section";
      current =
        current.parentElement &&
        current.parentElement.closest('[data-layout-role="' + parentRole + '"]');
    }
    return true;
  }
`;
}
