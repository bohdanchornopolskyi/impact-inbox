import { describe, expect, it } from "vitest";
import { sectionBlockSchema } from "../schemas/template/blocks/layout";
import type { SectionBlock } from "../schemas/template/blocks/layout";
import { adoptTemplateStyles } from "./adopt-template-styles";
import { contrastRatio } from "./color-contrast";
import {
  buildPlatformStarterModules,
  getPlatformStarterByName,
  type PlatformStarterName,
} from "./module-starters";
import { createTemplateLayoutContent } from "./template-layouts";

const cream = {
  width: 600,
  contentBackgroundColor: "#fdf6e3",
  textColor: "#5b3a1e",
};

function starter(name: PlatformStarterName): SectionBlock {
  return getPlatformStarterByName(name, { workspaceName: "Acme" })!.content;
}

function blocksOf(section: SectionBlock) {
  return section.children.flatMap((row) =>
    row.children.flatMap((column) => column.children),
  );
}

function propsOf(section: SectionBlock, type: string) {
  return blocksOf(section).find((block) => block.type === type)!
    .props as Record<string, unknown>;
}

describe("adoptTemplateStyles", () => {
  it("draws the dark hero in the template's colors", () => {
    const hero = adoptTemplateStyles(starter("Hero"), cream);

    expect(hero.styles?.backgroundColor).toBe("#5b3a1e");
    expect(propsOf(hero, "heading").color).toBe("#fdf6e3");
    expect(propsOf(hero, "button")).toMatchObject({
      backgroundColor: "#fdf6e3",
      textColor: "#5b3a1e",
    });
  });

  it("lets light sections show the template background and text color", () => {
    const cta = adoptTemplateStyles(starter("CTA band"), cream);

    expect(cta.styles).not.toHaveProperty("backgroundColor");
    expect(propsOf(cta, "heading").color).toBe("#5b3a1e");
    expect(propsOf(cta, "text")).not.toHaveProperty("color");
  });

  it("keeps every starter valid and readable on a dark template", () => {
    const paper = "#101010";
    for (const { name, content } of buildPlatformStarterModules({
      workspaceName: "Acme",
    })) {
      const adopted = adoptTemplateStyles(content, {
        width: 600,
        contentBackgroundColor: paper,
      });
      expect(sectionBlockSchema.safeParse(adopted).success, name).toBe(true);

      for (const block of blocksOf(adopted)) {
        if (block.type !== "heading" && block.type !== "text") {
          continue;
        }
        const background =
          block.styles?.backgroundColor ??
          adopted.styles?.backgroundColor ??
          paper;
        expect(
          contrastRatio(block.props.color ?? "#4b5563", background),
          `${name}: ${block.props.text}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("keeps the starter look in a template with default colors", () => {
    const hero = starter("Hero");
    const adopted = adoptTemplateStyles(hero, { width: 600 });

    expect(adopted.styles).toEqual(hero.styles);
    expect(propsOf(adopted, "heading")).toEqual(propsOf(hero, "heading"));
  });

  it("leaves colors a user picked", () => {
    const hero = starter("Hero");
    hero.styles = { ...hero.styles, backgroundColor: "#14532d" };
    expect(adoptTemplateStyles(hero, cream)).toEqual(hero);

    const cta = starter("CTA band");
    Object.assign(propsOf(cta, "button"), {
      backgroundColor: "#dc2626",
      borderRadius: 9,
    });
    expect(propsOf(adoptTemplateStyles(cta, cream), "button")).toMatchObject({
      backgroundColor: "#dc2626",
      textColor: "#ffffff",
      borderRadius: 9,
    });
  });

  it("drops the old block defaults saved in library copies", () => {
    const cta = starter("CTA band");
    Object.assign(propsOf(cta, "text"), {
      color: "#4b5563",
      fontSize: 14,
      lineHeight: 1.6,
    });
    Object.assign(propsOf(cta, "button"), { borderRadius: 6 });
    const adopted = adoptTemplateStyles(cta, cream);

    expect(Object.keys(propsOf(adopted, "text"))).toEqual(["text"]);
    expect(propsOf(adopted, "button")).not.toHaveProperty("borderRadius");
  });

  it("colors starting layouts from the brand kit", () => {
    const content = createTemplateLayoutContent("launch", {
      workspaceName: "Acme",
      brandKit: { colors: { text: "#5b3a1e", contentBackground: "#fdf6e3" } },
    });

    expect(content.body[1]!.styles?.backgroundColor).toBe("#5b3a1e");
  });
});
