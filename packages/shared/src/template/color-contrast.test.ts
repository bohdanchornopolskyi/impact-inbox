import { describe, expect, it } from "vitest";
import { contrastRatio } from "./color-contrast";

describe("contrastRatio", () => {
  it("measures hex colors in any order", () => {
    expect(contrastRatio("#000", "#ffffff")).toBeCloseTo(21);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21);
    expect(contrastRatio("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });

  it("returns null for colors it can't measure", () => {
    expect(contrastRatio("transparent", "#ffffff")).toBeNull();
    expect(contrastRatio("#ffffff00", "#ffffff")).toBeNull();
  });
});
