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

  it("renders an HTML block as written", async () => {
    const block = { ...createContentBlock("html"), props: { html: "<b>Hi</b>" } };
    const { html } = await renderTemplate(withBlocks([block as ContentBlock]));

    expect(html).toContain("<div><b>Hi</b></div>");
  });

  describe("template styles", () => {
    async function render(
      settings: Partial<TemplateContentData["settings"]>,
      block: ContentBlock,
    ) {
      const content = withBlocks([block]);
      content.settings = { ...content.settings, ...settings };
      return (await renderTemplate(content)).html;
    }
    const linkTag = (html: string, href: string) =>
      html.match(new RegExp(`<a[^>]*${href}[^>]*>`))![0];
    const buttonTag = (html: string) => linkTag(html, "https://example.com");
    const withProps = (type: "button" | "text", props: object) => {
      const block = createContentBlock(type);
      return { ...block, props: { ...block.props, ...props } } as ContentBlock;
    };
    const footer: ContentBlock = {
      id: "footer",
      type: "footer",
      props: { links: [{ text: "Privacy", href: "https://example.com/privacy" }] },
    };

    it("uses the headings font for headings only", async () => {
      const settings = { fontFamily: "Arial", headingFontFamily: "Georgia" };
      const heading = await render(settings, createContentBlock("heading"));
      const text = await render(settings, createContentBlock("text"));

      expect(heading.match(/<h1[^>]*>/)![0]).toContain("font-family:Georgia");
      expect(heading).toContain("h6 { font-family: Georgia; }");
      expect(text.match(/<p[^>]*>/)![0]).toContain("font-family:Arial");
    });

    it("rounds the email body corners", async () => {
      const text = createContentBlock("text");
      const bodyTag = (html: string) => html.match(/<table[^>]*data-canvas-body[^>]*>/)![0];

      expect(bodyTag(await render({ contentRadius: 16 }, text))).toContain(
        "border-radius:16px;overflow:hidden",
      );
      expect(bodyTag(await render({}, text))).not.toContain("border-radius");
    });

    it("underlines links always, on hover or never", async () => {
      const always = await render({ linkUnderline: "always" }, footer);
      const hover = await render({ linkUnderline: "hover" }, footer);
      const never = await render({ linkUnderline: "never" }, footer);
      const unset = await render({}, footer);

      expect(always).toMatch(/a \{ [^}]*text-decoration: underline; \}/);
      expect(linkTag(always, "privacy")).toContain("text-decoration:underline");
      expect(hover).toMatch(/a \{ [^}]*text-decoration: none; \}/);
      expect(hover).toContain(".text-link:hover { text-decoration: underline !important; }");
      expect(never).toMatch(/a \{ [^}]*text-decoration: none; \}/);
      expect(never).not.toContain(":hover");
      expect(unset).toMatch(/a \{ [^}]*text-decoration: underline; \}/);
      expect(linkTag(unset, "privacy")).toContain("text-decoration:none");
    });

    it("draws outline buttons in the block's own color", async () => {
      const button = withProps("button", { backgroundColor: "#c45c26" });
      const outline = buttonTag(await render({ buttonStyle: "outline" }, button));
      const filled = buttonTag(await render({ buttonStyle: "filled" }, button));

      expect(outline).toContain("background-color:transparent;color:#c45c26");
      expect(outline).toContain("border-width:1px;border-color:#c45c26");
      expect(filled).toContain("background-color:#c45c26;color:#ffffff");
      expect(
        buttonTag(
          await render(
            { buttonStyle: "outline" },
            withProps("button", { borderWidth: 3, borderColor: "#000000" }),
          ),
        ),
      ).toContain("border-width:3px;border-color:#000000");
    });

    it("rounds buttons unless the block sets its own radius", async () => {
      const settings = { buttonRadius: 20 };
      expect(
        buttonTag(await render(settings, createContentBlock("button"))),
      ).toContain("border-radius:20px");
      expect(
        buttonTag(await render(settings, withProps("button", { borderRadius: 2 }))),
      ).toContain("border-radius:2px");
    });

    it("gives new text the body size and color unless the block sets them", async () => {
      const settings = { fontSize: 16, textColor: "#5b3a1e" };
      const paragraph = (html: string) => html.match(/<p[^>]*>/)![0];
      const inherited = paragraph(await render(settings, createContentBlock("text")));
      const own = paragraph(
        await render(settings, withProps("text", { fontSize: 20, color: "#111111" })),
      );

      expect(inherited).toContain("font-size:16px");
      expect(inherited).toContain("color:#5b3a1e");
      expect(own).toContain("font-size:20px");
      expect(own).toContain("color:#111111");
    });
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
