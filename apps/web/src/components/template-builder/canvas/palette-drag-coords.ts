function isPointInRect(
  rect: DOMRectReadOnly,
  clientX: number,
  clientY: number,
): boolean {
  return (
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom
  );
}

export function viewportToIframeCoords(
  iframeRect: DOMRectReadOnly,
  clientX: number,
  clientY: number,
  zoom = 1,
): { clientX: number; clientY: number; isOverIframe: boolean } {
  const isOverIframe = isPointInRect(iframeRect, clientX, clientY);

  return {
    clientX: isOverIframe ? (clientX - iframeRect.left) / zoom : -1,
    clientY: isOverIframe ? (clientY - iframeRect.top) / zoom : -1,
    isOverIframe,
  };
}

export function iframeToViewportY(
  iframeRect: DOMRectReadOnly,
  iframeClientY: number,
  zoom = 1,
): number {
  return iframeRect.top + iframeClientY * zoom;
}

export function dropAreaToIframeCoords(
  dropAreaRect: DOMRectReadOnly | null,
  iframeRect: DOMRectReadOnly | null,
  clientX: number,
  clientY: number,
  zoom = 1,
): { clientX: number; clientY: number; isOverDropArea: boolean } {
  if (
    !dropAreaRect ||
    !iframeRect ||
    !isPointInRect(dropAreaRect, clientX, clientY)
  ) {
    return { clientX: -1, clientY: -1, isOverDropArea: false };
  }

  const width = iframeRect.width / zoom;
  const height = iframeRect.height / zoom;

  return {
    clientX: Math.min(width, Math.max(0, (clientX - iframeRect.left) / zoom)),
    clientY: Math.min(height, Math.max(0, (clientY - iframeRect.top) / zoom)),
    isOverDropArea: true,
  };
}

export function toIframePointerCoords(
  dropArea: HTMLElement | null,
  iframe: HTMLIFrameElement | null,
  clientX: number,
  clientY: number,
  zoom = 1,
): { clientX: number; clientY: number } {
  const { clientX: iframeX, clientY: iframeY } = dropAreaToIframeCoords(
    dropArea?.getBoundingClientRect() ?? null,
    iframe?.getBoundingClientRect() ?? null,
    clientX,
    clientY,
    zoom,
  );

  return { clientX: iframeX, clientY: iframeY };
}
