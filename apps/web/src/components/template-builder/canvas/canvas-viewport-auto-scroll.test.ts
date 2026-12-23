import { describe, expect, it, vi } from "vitest";
import {
  getRevealScrollDelta,
  stepCanvasViewportAutoScroll,
} from "./canvas-viewport-auto-scroll";

describe("stepCanvasViewportAutoScroll", () => {
  it("scrolls down when pointer is near the bottom edge", () => {
    const scrollContainer = {
      scrollTop: 100,
      getBoundingClientRect: () => ({
        top: 200,
        bottom: 800,
        left: 0,
        right: 600,
        width: 600,
        height: 600,
        x: 0,
        y: 200,
        toJSON: () => ({}),
      }),
    } as unknown as HTMLElement;

    stepCanvasViewportAutoScroll(scrollContainer, 760);

    expect(scrollContainer.scrollTop).toBeGreaterThan(100);
  });

  it("scrolls up when pointer is near the top edge", () => {
    const scrollContainer = {
      scrollTop: 100,
      getBoundingClientRect: vi.fn(() => ({
        top: 200,
        bottom: 800,
        left: 0,
        right: 600,
        width: 600,
        height: 600,
        x: 0,
        y: 200,
        toJSON: () => ({}),
      })),
    } as unknown as HTMLElement;

    stepCanvasViewportAutoScroll(scrollContainer, 210);

    expect(scrollContainer.scrollTop).toBeLessThan(100);
  });

  it("does not scroll when pointer is in the middle", () => {
    const scrollContainer = {
      scrollTop: 100,
      getBoundingClientRect: () => ({
        top: 200,
        bottom: 800,
        left: 0,
        right: 600,
        width: 600,
        height: 600,
        x: 0,
        y: 200,
        toJSON: () => ({}),
      }),
    } as unknown as HTMLElement;

    stepCanvasViewportAutoScroll(scrollContainer, 500);

    expect(scrollContainer.scrollTop).toBe(100);
  });
});

describe("getRevealScrollDelta", () => {
  const view = { top: 100, bottom: 700 };

  it("stays put when the block is visible", () => {
    expect(getRevealScrollDelta(view, { top: 200, bottom: 260 })).toBe(0);
    expect(getRevealScrollDelta(view, { top: 640, bottom: 1400 })).toBe(0);
  });

  it("scrolls down to a block below the view", () => {
    expect(getRevealScrollDelta(view, { top: 900, bottom: 932 })).toBe(280);
  });

  it("scrolls up to a block above the view", () => {
    expect(getRevealScrollDelta(view, { top: -300, bottom: -200 })).toBe(-448);
  });

  it("shows the top of a block taller than the view", () => {
    expect(getRevealScrollDelta(view, { top: 900, bottom: 1700 })).toBe(752);
  });
});
