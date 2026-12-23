import { describe, expect, it } from "vitest";
import { templateContentSchema } from "../schemas/template/content";
import { isEmptyModuleSection } from "./module-starters";
import { createTemplateLayoutContent, TEMPLATE_LAYOUTS } from "./template-layouts";

describe("template layouts", () => {
  it.each(TEMPLATE_LAYOUTS)("builds a valid $label email", ({ id }) => {
    const content = createTemplateLayoutContent(id, {
      workspaceName: "Acme",
      brandKit: { logoUrl: "https://example.com/logo.png" },
    });

    expect(templateContentSchema.parse(content)).toEqual(content);
    expect(content.body.some(isEmptyModuleSection)).toBe(false);

    const json = JSON.stringify(content);
    expect(json).toContain("https://example.com/logo.png");
    expect(json).toContain('"type":"footer"');

    const ids = [...json.matchAll(/"id":"([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
