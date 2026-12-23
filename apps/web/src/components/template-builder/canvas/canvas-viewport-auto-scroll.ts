const EDGE_PX = 56;
const MAX_STEP_PX = 14;

export function stepCanvasViewportAutoScroll(
  scrollContainer: HTMLElement,
  viewportClientY: number,
): void {
  const rect = scrollContainer.getBoundingClientRect();
  const fromTop = viewportClientY - rect.top;
  const fromBottom = rect.bottom - viewportClientY;

  if (fromTop >= 0 && fromTop < EDGE_PX) {
    const intensity = 1 - fromTop / EDGE_PX;
    scrollContainer.scrollTop -= Math.ceil(MAX_STEP_PX * intensity);
    return;
  }

  if (fromBottom >= 0 && fromBottom < EDGE_PX) {
    const intensity = 1 - fromBottom / EDGE_PX;
    scrollContainer.scrollTop += Math.ceil(MAX_STEP_PX * intensity);
  }
}

const REVEAL_MIN_VISIBLE_PX = 48;
const REVEAL_MARGIN_PX = 48;

type VerticalRange = { top: number; bottom: number };

/** Scroll distance that brings a block into view, or 0 when enough of it already shows. */
export function getRevealScrollDelta(
  view: VerticalRange,
  block: VerticalRange,
): number {
  const visible =
    Math.min(view.bottom, block.bottom) - Math.max(view.top, block.top);
  const blockHeight = block.bottom - block.top;

  if (visible >= Math.min(blockHeight, REVEAL_MIN_VISIBLE_PX)) {
    return 0;
  }

  const fits = blockHeight + REVEAL_MARGIN_PX * 2 <= view.bottom - view.top;
  if (fits && block.bottom > view.bottom) {
    return block.bottom + REVEAL_MARGIN_PX - view.bottom;
  }

  return block.top - REVEAL_MARGIN_PX - view.top;
}
