import { describe, expect, it } from "vitest";
import {
  addContentBlock,
  ensureDefaultStructure,
  moveContentBlock,
  updateBlockProps,
  updateBlockStyles,
  updateSettings,
  type TemplateContentData,
} from "@repo/shared";
import { buildLayersTree, getLayersTreeKey } from "./layers-tree";

function starter(): TemplateContentData {
  const content = ensureDefaultStructure({
    version: 1,
    settings: { width: 600 },
    body: [],
  });
  const columnId = content.body[0]!.children[0]!.children[0]!.id;
  return addContentBlock(content, columnId, "heading").content;
}

describe("buildLayersTree", () => {
  function excerptOf(
    type: "heading" | "richtext" | "spacer",
    props: Record<string, unknown>,
  ) {
    const content = starter();
    const columnId = content.body[0]!.children[0]!.children[0]!.id;
    const added = addContentBlock(content, columnId, type).content;
    const block = added.body[0]!.children[0]!.children[0]!.children[1]!;
    const tree = buildLayersTree(updateBlockProps(added, block.id, props));
    return tree[0]!.children![0]!.children![0]!.children![1]!.excerpt;
  }

  it("shows collapsed, shortened block text", () => {
    expect(excerptOf("heading", { text: "  Spring\n sale " })).toBe(
      "Spring sale",
    );
    expect(excerptOf("heading", { text: "a".repeat(200) })).toHaveLength(60);
  });

  it("reads rich text without tags, comments, styles or entities", () => {
    expect(
      excerptOf("richtext", {
        html: "<style>p{color:red}</style><!-- x --><p>Fish&nbsp;&amp; <b>chips</b></p>",
      }),
    ).toBe("Fish & chips");
  });

  it("has no excerpt when a block has no text", () => {
    expect(excerptOf("heading", { text: "  " })).toBeUndefined();
    expect(excerptOf("spacer", {})).toBeUndefined();
  });
});

describe("getLayersTreeKey", () => {
  it("changes with block text but not with styles", () => {
    const content = starter();
    const headingId = content.body[0]!.children[0]!.children[0]!.children[0]!.id;
    const nextText = updateBlockProps(content, headingId, { text: "Updated" });
    const nextStyles = updateBlockStyles(content, headingId, {
      backgroundColor: "#111111",
    });

    expect(getLayersTreeKey(nextText)).not.toBe(getLayersTreeKey(content));
    expect(getLayersTreeKey(nextStyles)).toBe(getLayersTreeKey(content));
  });

  it("stays stable when template settings change", () => {
    const content = starter();
    const next = updateSettings(content, { width: 640 });

    expect(getLayersTreeKey(next)).toBe(getLayersTreeKey(content));
  });

  it("changes when a block is added, moved, or removed", () => {
    const content = starter();
    const columnId = content.body[0]!.children[0]!.children[0]!.id;
    const headingId = content.body[0]!.children[0]!.children[0]!.children[0]!.id;
    const withButton = addContentBlock(content, columnId, "button").content;
    const moved = moveContentBlock(withButton, headingId, columnId, 1).content;

    expect(getLayersTreeKey(withButton)).not.toBe(getLayersTreeKey(content));
    expect(getLayersTreeKey(moved)).not.toBe(getLayersTreeKey(withButton));
  });
});
