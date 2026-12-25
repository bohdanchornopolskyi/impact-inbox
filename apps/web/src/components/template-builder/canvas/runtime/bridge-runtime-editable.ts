export function getCanvasBridgeEditableRuntime(): string {
  return `
  function resolveElement(target) {
    if (!target) {
      return null;
    }
    if (target.nodeType === 3) {
      return target.parentElement;
    }
    if (target.nodeType === 1) {
      return target;
    }
    return null;
  }

  function isPlainTextEditableBlock(block) {
    var type = block.getAttribute("data-block-type");
    return plainTextEditableTypes.indexOf(type) !== -1;
  }

  function isRichtextEditableBlock(block) {
    var type = block.getAttribute("data-block-type");
    return richtextEditableTypes.indexOf(type) !== -1;
  }

  function isCanvasEditableBlock(block) {
    return isPlainTextEditableBlock(block) || isRichtextEditableBlock(block);
  }

  function resolveChromeElement(block) {
    if (!block) {
      return block;
    }

    if (block.hasAttribute("data-layout-role")) {
      return block;
    }

    if (isRichtextEditableBlock(block)) {
      var richtext = block.querySelector("[data-editable-kind=richtext]");
      if (richtext) {
        return richtext;
      }
    }

    return block;
  }

  function findEditableElement(block) {
    if (!isCanvasEditableBlock(block)) {
      return null;
    }

    var marked = block.querySelector("[data-editable]");
    if (marked) {
      return marked;
    }

    if (isPlainTextEditableBlock(block)) {
      return (
        block.querySelector("h1 span, h2 span, h3 span, h4 span, h5 span, h6 span, p span") ||
        block.querySelector("h1,h2,h3,h4,h5,h6,p")
      );
    }

    return null;
  }

  function findEditableBlock(target) {
    var element = resolveElement(target);
    if (!element) {
      return null;
    }

    var block = element.closest("[data-block-id]");
    if (!block || !isCanvasEditableBlock(block)) {
      return null;
    }

    return block;
  }

  function findEditableTarget(target) {
    var element = resolveElement(target);
    if (!element) {
      return null;
    }

    var block = element.closest("[data-block-id]");
    if (!block || !isCanvasEditableBlock(block)) {
      return null;
    }

    var editable = element.closest("[data-editable]");
    if (
      editable &&
      editable !== block &&
      !editable.hasAttribute("data-block-id")
    ) {
      return editable;
    }

    return findEditableElement(block);
  }
`;
}
