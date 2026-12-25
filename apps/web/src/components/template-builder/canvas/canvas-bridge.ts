import {
  CANVAS_DRAG_ACTIVATION_PX,
  CANVAS_PLAIN_TEXT_EDITABLE_TYPES,
  CANVAS_RICHTEXT_EDITABLE_TYPES,
  RICHTEXT_HEADING_INLINE_STYLES,
  TEMPLATE_BLOCK_DEFINITIONS,
  getCanvasDropTargetRuntimeScript,
} from "@repo/shared";
import { getBuilderShortcutRuntimeScript } from "../builder-shortcut";
import { getCanvasBridgeStyles } from "./canvas-bridge-styles";
import { getCanvasBridgeBootRuntime } from "./runtime/bridge-runtime-boot";
import { getCanvasBridgeChromeRuntime } from "./runtime/bridge-runtime-chrome";
import { getCanvasBridgeDndRuntime } from "./runtime/bridge-runtime-dnd";
import { getCanvasBridgeDropIndicatorRuntime } from "./runtime/bridge-runtime-drop-indicator";
import { getCanvasBridgeDropTargetRuntime } from "./runtime/bridge-runtime-drop-target";
import { getCanvasBridgeEditableRuntime } from "./runtime/bridge-runtime-editable";
import { getCanvasBridgeEditingRuntime } from "./runtime/bridge-runtime-editing";
import { getCanvasBridgePreviewRuntime } from "./runtime/bridge-runtime-preview";
import { getCanvasBridgeRichtextRuntime } from "./runtime/bridge-runtime-richtext";
import { getCanvasBridgeToolbarRuntime } from "./runtime/bridge-runtime-toolbar";

export type { CanvasBridgeInboundMessage } from "./canvas-bridge-protocol";
export {
  RICHTEXT_HEADING_TAGS,
  isBlockSelectMessage,
  isBlockEditStartMessage,
  isBlockEditCommitMessage,
  isBlockEditSyncMessage,
  isBlockEditCancelMessage,
  isRichtextFormatStateMessage,
  isPreviewNeedsReloadMessage,
  isCanvasDropTargetMessage,
  isCanvasPaletteDragCommitMessage,
} from "./canvas-bridge-protocol";
export type {
  BlockSelectMessage,
  BlockEditStartMessage,
  BlockEditCommitMessage,
  BlockEditSyncMessage,
  BlockEditCancelMessage,
  RichtextFormatStateData,
  RichtextFormatStateMessage,
  RichtextHeadingTag,
  SelectBlockMessage,
  UpdatePreviewMessage,
  PreviewNeedsReloadMessage,
  CanvasDropTargetMessage,
  CanvasPaletteDragCommitMessage,
} from "./canvas-bridge-protocol";

type CanvasBridgeOptions = {
  canEdit: boolean;
};

function buildBridgeScript(canEdit: boolean): string {
  const plainTextEditableTypes = JSON.stringify([
    ...CANVAS_PLAIN_TEXT_EDITABLE_TYPES,
  ]);
  const richtextEditableTypes = JSON.stringify([
    ...CANVAS_RICHTEXT_EDITABLE_TYPES,
  ]);
  const starterTexts = JSON.stringify({
    heading: TEMPLATE_BLOCK_DEFINITIONS.heading.defaultProps.text,
    text: TEMPLATE_BLOCK_DEFINITIONS.text.defaultProps.text,
    richtext: TEMPLATE_BLOCK_DEFINITIONS.richtext.defaultProps.html.replace(
      /<[^>]+>/g,
      "",
    ),
  });
  const richtextHeadingStyles = JSON.stringify(RICHTEXT_HEADING_INLINE_STYLES);
  const dragActivationPx = CANVAS_DRAG_ACTIVATION_PX;
  const dropTargetRuntime = getCanvasDropTargetRuntimeScript();

  return `(function () {
  ${dropTargetRuntime}
  var canEdit = ${JSON.stringify(canEdit)};
  var dragActivationPx = ${dragActivationPx};
  var plainTextEditableTypes = ${plainTextEditableTypes};
  var richtextEditableTypes = ${richtextEditableTypes};
  var richtextHeadingStyles = ${richtextHeadingStyles};
  var starterTexts = ${starterTexts};
  var layer = null;
  var hoverFrame = null;
  var hoverTag = null;
  var selectionFrame = null;
  var selectionTag = null;
  var toolbar = null;
  var toolbarLabel = null;
  var toolbarActions = null;
  var dropIndicator = null;
  var selectedBlockId = null;
  var hoveredBlock = null;
  var resizeObserver = null;
  var editingElement = null;
  var editingBlockId = null;
  var editingKind = null;
  var editingSnapshotHtml = null;
  var savedRange = null;
  var linkFieldOpen = false;
  var syncTimer = null;
  var activeDropTarget = null;
  var isDragSession = false;
  var dragBlockId = null;
  var dragKind = null;
  var dragPointer = null;
  var suppressBlockClick = false;
  var dragHandleSvg =
    '<svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><circle cx="4" cy="3" r="1.2" fill="currentColor"/><circle cx="10" cy="3" r="1.2" fill="currentColor"/><circle cx="4" cy="7" r="1.2" fill="currentColor"/><circle cx="10" cy="7" r="1.2" fill="currentColor"/><circle cx="4" cy="11" r="1.2" fill="currentColor"/><circle cx="10" cy="11" r="1.2" fill="currentColor"/></svg>';
  var moveUpSvg =
    '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>';
  var moveDownSvg =
    '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>';
  var moveLeftSvg =
    '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>';
  var moveRightSvg =
    '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
  var duplicateSvg =
    '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';
  var deleteSvg =
    '<svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M2.5 4h9M5.5 4V2.6h3V4M3.9 4l.6 8.1a1 1 0 0 0 1 .9h3a1 1 0 0 0 1-.9L10.1 4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';

  ${getBuilderShortcutRuntimeScript()}
  ${getCanvasBridgeEditingRuntime()}
  ${getCanvasBridgeRichtextRuntime()}
  ${getCanvasBridgeEditableRuntime()}
  ${getCanvasBridgeDndRuntime()}
  ${getCanvasBridgeDropTargetRuntime()}
  ${getCanvasBridgeDropIndicatorRuntime()}
  ${getCanvasBridgeToolbarRuntime()}
  ${getCanvasBridgeChromeRuntime()}
  ${getCanvasBridgePreviewRuntime()}
  ${getCanvasBridgeBootRuntime()}
})();`;
}

export function buildCanvasBridgeDocument(
  html: string,
  options: CanvasBridgeOptions,
): string {
  const injection = `${getCanvasBridgeStyles(options.canEdit)}<script id="canvas-bridge-script">${buildBridgeScript(options.canEdit)}</script>`;

  if (html.includes("</body>")) {
    return html.replace("</body>", `${injection}</body>`);
  }

  return `${html}${injection}`;
}
