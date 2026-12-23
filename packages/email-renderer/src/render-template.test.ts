import { describe, expect, it } from "vitest";
import {
  createContentBlock,
  createEmptyTemplateContent,
  type ContentBlock,
  type TemplateContentData,
} from "@repo/shared";
import { renderTemplate } from "./index";

const sampleContent: TemplateContentData = {
  version: 1,
  settings: {
    width: 600,
    preheader: "Preview text",
    linkColor: "#ff0000",
    textColor: "#111111",
  },
  body: [
    {
      id: "section-1",
      type: "section",
      props: {
        backgroundImage: "https://example.com/bg.png",
        backgroundSize: "cover",
      },
      children: [
        {
          id: "row-1",
          type: "row",
          props: { gap: 12 },
          children: [
            {
              id: "col-1",
              type: "column",
              props: { width: 50 },
              children: [
                {
                  id: "heading-1",
                  type: "heading",
                  props: { text: "Hello World", level: 1 },
                  styles: { letterSpacing: 1 },
                },
                {
                  id: "logo-1",
                  type: "logo",
                  props: {
                    src: "https://example.com/logo.png",
                    align: "center",
                  },
                },
                {
                  id: "video-1",
                  type: "video",
                  props: {
                    thumbnailSrc: "https://example.com/thumb.png",
                    videoUrl: "https://example.com/video",
                  },
                },
                {
                  id: "footer-1",
                  type: "footer",
                  props: {
                    companyName: "Acme Inc",
                    unsubscribeUrl: "https://example.com/unsubscribe",
                  },
                },
                {
                  id: "qr-1",
                  type: "qr",
                  props: { data: "https://example.com/qr" },
                },
              ],
            },
            {
              id: "col-2",
              type: "column",
              props: { width: 50 },
              children: [
                {
                  id: "shape-1",
                  type: "shape",
                  props: { shape: "triangle", color: "#2563eb", width: 40, height: 40 },
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

function withBlocks(blocks: ContentBlock[]): TemplateContentData {
  const content = createEmptyTemplateContent();
  content.body[0]!.children[0]!.children[0]!.children = blocks;
  return content;
}

describe("renderTemplate", () => {
  it("returns html and plain text output", async () => {
    const result = await renderTemplate(sampleContent);

    expect(result.html).toContain("Hello World");
    expect(result.html).toContain("Watch Video");
    expect(result.html).toContain("Acme Inc");
    expect(result.html).toContain("Preview text");
    expect(result.html).toContain("#ff0000");
    expect(result.html).toContain("background-image");
    expect(result.html).toContain("letter-spacing:1px");
    expect(result.html).toContain("data:image/png;base64");
    expect(result.html).toContain('data-editable=""');
    expect(result.html).toContain('data-block-id="heading-1"');
    expect(result.html).toContain('data-block-id="section-1"');
    expect(result.html).toContain('data-layout-role="section"');
    expect(result.html).toContain('data-layout-role="row"');
    expect(result.html).toContain('data-layout-role="column"');
    expect(result.html).toContain('data-block-label="Section"');
    expect(result.text).toContain("Hello World");
    expect(result.text).toContain("Watch Video: https://example.com/video");
    expect(result.text).toContain("https://example.com/qr");
  });

  it("draws a divider as a single line with its spacing outside", async () => {
    const divider = createContentBlock("divider");
    const { html } = await renderTemplate(withBlocks([divider]));
    const hr = html.match(/<hr[^>]*>/)![0];

    expect(hr).toContain("border-top:1px solid");
    expect(hr).not.toMatch(/border-width|padding/);
    expect(html).toContain("padding:16px 0px 16px 0px");
  });

  it("tags rows with several columns for mobile spacing", async () => {
    const content = withBlocks([]);
    const row = content.body[0]!.children[0]!;
    const single = await renderTemplate(content);
    row.children = [row.children[0]!, { ...row.children[0]!, id: "right" }];
    const several = await renderTemplate(content);

    expect(single.html).not.toContain(`class="row-${row.id}"`);
    expect(several.html).toContain(`class="row-${row.id}"`);
  });

  it("fills every table cell, or only alternate rows when striped", async () => {
    const table = createContentBlock("table") as Extract<ContentBlock, { type: "table" }>;
    const props = {
      ...table.props,
      rows: [["12 Mill Lane, Unit 4", "a"], ["b", "c"]],
      cellBackgroundColor: "#abcdef",
    };
    const fills = async (striped: boolean) => {
      const { html } = await renderTemplate(withBlocks([{ ...table, props: { ...props, striped } }]));
      expect(html).toContain("12 Mill Lane, Unit 4</td>");
      return html.match(/background-color:#abcdef/g)!.length;
    };

    expect(await fills(false)).toBe(2);
    expect(await fills(true)).toBe(1);
  });

  it("adds the row gap to a column's own padding", async () => {
    const content = withBlocks([]);
    const row = content.body[0]!.children[0]!;
    row.props.gap = 16;
    row.children = [
      { ...row.children[0]!, id: "left", styles: { padding: 10 } },
      { ...row.children[0]!, id: "right" },
    ];
    const { html } = await renderTemplate(content);

    expect(html).toContain("padding:10px 18px 10px 10px");
    expect(html).toContain("padding:0px 0px 0px 8px");
  });

  it("keeps a merge tag link in the href", async () => {
    const footer = createContentBlock("footer");
    const { html } = await renderTemplate(
      withBlocks([
        {
          ...footer,
          props: { ...footer.props, unsubscribeUrl: "{{unsubscribeUrl}}" },
        } as ContentBlock,
      ]),
    );

    expect(html).toContain('href="{{unsubscribeUrl}}"');
  });
});
