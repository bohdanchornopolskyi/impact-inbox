import { describe, expect, it } from "vitest";
import { fontOptions, isWebFont } from "./email-fonts";

describe("fontOptions", () => {
  it("keeps a custom stack selectable next to the email-safe fonts", () => {
    const custom = "'Brand Sans', Arial, sans-serif";

    expect(fontOptions(custom)[0]).toEqual({
      value: custom,
      label: "Brand Sans (custom)",
    });
    expect(fontOptions(custom)).toHaveLength(fontOptions("").length + 1);
  });

  it("does not repeat a listed font", () => {
    const listed = fontOptions("")[0]!.value;
    expect(fontOptions(listed)).toEqual(fontOptions(""));
  });
});

describe("isWebFont", () => {
  it("goes by the first family in the stack", () => {
    expect(isWebFont("Inter, Helvetica, Arial, sans-serif")).toBe(true);
    expect(isWebFont('"Trebuchet MS", sans-serif')).toBe(false);
    expect(isWebFont("Georgia, serif")).toBe(false);
    expect(isWebFont("")).toBe(false);
  });
});
