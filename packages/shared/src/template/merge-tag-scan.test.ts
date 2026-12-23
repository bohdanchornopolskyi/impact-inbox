import { describe, expect, it } from "vitest";
import { createEmptyTemplateContent } from "./create-block";
import {
  collectMergeTagSourceTexts,
  findUnknownMergeTagsInContent,
} from "./merge-tag-scan";
import { addContentBlock, updateBlockProps } from "./tree-ops";

describe("merge-tag-scan", () => {
  it("collects subject and block text fields", () => {
    let content = createEmptyTemplateContent();
    content = {
      ...content,
      settings: {
        ...content.settings,
        subject: "Hi {{firstName}}",
        preheader: "{{workspaceName}}",
      },
    };
    const columnId = content.body[0]?.children[0]?.children[0]?.id;
    if (!columnId) {
      throw new Error("missing column");
    }
    content = addContentBlock(content, columnId, "heading").content;

    const texts = collectMergeTagSourceTexts(content);
    expect(texts).toContain("Hi {{firstName}}");
    expect(texts).toContain("{{workspaceName}}");
  });

  it("flags unknown tags against phase 2 allowlist", () => {
    let content = createEmptyTemplateContent();
    content = {
      ...content,
      settings: {
        ...content.settings,
        subject: "Hello {{firstName}} and {{companyName}}",
      },
    };

    expect(findUnknownMergeTagsInContent(content)).toEqual(["companyName"]);
  });

  it("treats a fallback suffix as the tag name", () => {
    const content = {
      ...createEmptyTemplateContent(),
      settings: {
        ...createEmptyTemplateContent().settings,
        subject: "Hi {{firstName|there}}",
      },
    };

    expect(findUnknownMergeTagsInContent(content)).toEqual([]);
  });

  it("returns empty when all tags are known", () => {
    const content = {
      ...createEmptyTemplateContent(),
      settings: {
        ...createEmptyTemplateContent().settings,
        subject: "{{email}} — {{unsubscribeUrl}}",
      },
    };

    expect(findUnknownMergeTagsInContent(content)).toEqual([]);
  });

  it("flags an unknown tag in a button link", () => {
    let content = createEmptyTemplateContent();
    const columnId = content.body[0]!.children[0]!.children[0]!.id;
    content = addContentBlock(content, columnId, "button").content;
    const button = content.body[0]!.children[0]!.children[0]!.children[0]!;
    content = updateBlockProps(content, button.id, { href: "{{shopLink}}" });

    expect(findUnknownMergeTagsInContent(content)).toEqual(["shopLink"]);
  });
});
