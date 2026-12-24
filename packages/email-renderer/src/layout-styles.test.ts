import { describe, expect, it } from "vitest";
import type { TemplateContentData } from "@repo/shared";
import { columnGapPadding } from "./blocks/layout";
import { buildLayoutMobileStyles } from "./layout-styles";

const baseContent: TemplateContentData = {
  version: 1,
  settings: { width: 600 },
  body: [
    {
      id: "section-1",
      type: "section",
      props: { reverseColumnsOnMobile: true },
      children: [
        {
          id: "row-1",
          type: "row",
          props: {},
          children: [
            {
              id: "col-1",
              type: "column",
              props: {},
              children: [],
            },
          ],
        },
      ],
    },
  ],
};

describe("buildLayoutMobileStyles", () => {
  it("includes stack-column mobile styles", () => {
    const css = buildLayoutMobileStyles(baseContent);

    expect(css).toContain(".stack-column");
    expect(css).toContain("max-width: 480px");
  });

  it("includes reverse styles when section requests mobile reversal", () => {
    const css = buildLayoutMobileStyles(baseContent);

    expect(css).toContain(".row-row-1");
    expect(css).toContain("column-reverse");
  });

  it("prefers row-level reverseOnMobile over section default", () => {
    const content: TemplateContentData = {
      ...baseContent,
      body: [
        {
          ...baseContent.body[0]!,
          props: { reverseColumnsOnMobile: false },
          children: [
            {
              id: "row-2",
              type: "row",
              props: { reverseOnMobile: true },
              children: [
                {
                  id: "col-2",
                  type: "column",
                  props: {},
                  children: [],
                },
              ],
            },
          ],
        },
      ],
    };

    const css = buildLayoutMobileStyles(content);

    expect(css).toContain(".row-row-2");
    expect(css).toContain("column-reverse");
  });
});

describe("stacked column spacing", () => {
  function cssForRow(
    gap: number | undefined,
    columnCount: number,
    reverseOnMobile = false,
  ) {
    const section = baseContent.body[0]!;
    const row = section.children[0]!;
    const children = Array.from({ length: columnCount }, (_, index) => ({
      ...row.children[0]!,
      id: `col-${index}`,
    }));
    return buildLayoutMobileStyles({
      ...baseContent,
      body: [{ ...section, children: [{ ...row, props: { gap, reverseOnMobile }, children }] }],
    });
  }

  it.each([
    [24, "24px"],
    [undefined, "16px"],
    [0, "0px"],
  ])("puts a row gap of %s between stacked columns as %s", (gap, margin) => {
    const css = cssForRow(gap, 2);
    const rule = css.slice(css.indexOf(".row-row-1 .stack-column + .stack-column"));

    expect(rule).toContain(`margin-top: ${margin} !important`);
  });

  it("reverses the columns, not the table body, and keeps the gap between them", () => {
    const css = cssForRow(24, 2, true);

    expect(css).toMatch(
      /\.row-row-1 > tbody > tr \{\s*display: flex !important;\s*flex-direction: column-reverse/,
    );
    expect(css).toContain("margin-bottom: 24px !important");
    expect(css).not.toContain("margin-top");
  });

  it("adds nothing to a single column or outside the mobile query", () => {
    expect(cssForRow(24, 1)).not.toContain("margin-top");
    expect(cssForRow(24, 2)).toMatch(
      /@media only screen and \(max-width: 480px\) \{\s*\.row-row-1 \.stack-column \+/,
    );
  });
});

describe("columnGapPadding", () => {
  it.each([
    [16, 2],
    [12, 3],
    [16, 3],
    [10, 4],
  ])("splits a %ipx gap evenly between %i columns", (gap, count) => {
    const sides = Array.from({ length: count }, (_, index) =>
      columnGapPadding(gap, index, count),
    );
    const lost = sides.map(({ left, right }) => left + right);

    expect(sides[0]!.left).toBe(0);
    expect(sides.at(-1)!.right).toBe(0);
    for (let index = 1; index < count; index += 1) {
      expect(sides[index - 1]!.right + sides[index]!.left).toBe(gap);
    }
    expect(Math.max(...lost) - Math.min(...lost)).toBeLessThanOrEqual(1);
  });
});
