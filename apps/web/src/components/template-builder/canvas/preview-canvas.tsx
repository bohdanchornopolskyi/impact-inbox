"use client";

import { useRef, type RefObject } from "react";
import { previewWidth } from "@/lib/templates/use-rendered-preview";
import { useBuilder } from "../builder-provider";
import { CANVAS_TOOLBAR_GUTTER } from "./canvas-bridge-styles";
import { CanvasSelectionBar } from "./canvas-selection-bar";
import { CanvasSubjectCard } from "./canvas-subject-card";
import {
  CanvasIframeSelectionBridge,
  usePreviewCanvasRuntime,
} from "./use-preview-canvas-runtime";

const CANVAS_MIN_HEIGHT = 640;

export function PreviewCanvas() {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-canvas-bg">
      <CanvasSelectionBar />
      <CanvasViewport />
      <CanvasViewOnlyBanner />
    </div>
  );
}

function CanvasViewport() {
  const previewZoom = useBuilder((s) => s.previewZoom);
  const previewDevice = useBuilder((s) => s.previewDevice);
  const settingsWidth = useBuilder((s) => s.content.settings.width);
  const canvasWidth = previewWidth(previewDevice, { width: settingsWidth });
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={scrollContainerRef}
      className="flex min-h-0 flex-1 overflow-auto px-8 pt-4.5 pb-8"
    >
      <div
        className="flex flex-col items-start gap-3 self-start mx-auto"
        style={{ zoom: previewZoom / 100 }}
      >
        <CanvasSubjectCard width={canvasWidth} />
        <CanvasIframeHost
          scrollContainerRef={scrollContainerRef}
          canvasWidth={canvasWidth}
        />
      </div>
    </div>
  );
}

function CanvasIframeHost({
  scrollContainerRef,
  canvasWidth,
}: {
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  canvasWidth: number;
}) {
  const canEdit = useBuilder((s) => s.canEdit);
  const { iframeRef, iframeSrcDoc, handleIframeLoad, postToIframe } =
    usePreviewCanvasRuntime(scrollContainerRef);

  return (
    <div
      className="relative"
      style={{
        width: canvasWidth + (canEdit ? CANVAS_TOOLBAR_GUTTER : 0),
        minHeight: CANVAS_MIN_HEIGHT,
      }}
    >
      {/* Chrome never paints a sandboxed iframe that mounts with an empty srcDoc. */}
      {iframeSrcDoc ? (
        <iframe
          ref={iframeRef}
          title="Template preview"
          className="block w-full border-0"
          style={{ minHeight: CANVAS_MIN_HEIGHT }}
          srcDoc={iframeSrcDoc}
          sandbox="allow-scripts"
          onLoad={handleIframeLoad}
        />
      ) : null}
      <div
        className="pointer-events-none absolute inset-y-0 left-0 shadow-card"
        style={{ width: canvasWidth }}
      />
      <CanvasIframeSelectionBridge postToIframe={postToIframe} />
    </div>
  );
}

function CanvasViewOnlyBanner() {
  const canEdit = useBuilder((s) => s.canEdit);

  if (canEdit) {
    return null;
  }

  return (
    <p className="shrink-0 border-t border-border px-4 py-2 text-ui-xs text-text-3">
      View-only access
    </p>
  );
}
