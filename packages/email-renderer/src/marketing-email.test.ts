import {
  createContentBlock,
  createEmptyTemplateContent,
  FOOTER_ADDRESS_PROMPT,
  type ContentBlock,
} from "@repo/shared";
import { describe, expect, it, vi } from "vitest";
import { prepareMarketingEmail, renderTemplate } from "./index";
import type { MarketingRecipient } from "./marketing-email";

const physicalAddress = "9 Harbour Road\nAustin, TX 78701";
const htmlAddress = "9 Harbour Road, Austin, TX 78701";
const unsubscribeUrl = "https://app.test/u?t=abc&l=1";
const unsubscribeHref = 'href="https://app.test/u?t=abc&amp;l=1"';

function block(type: ContentBlock["type"], props: object): ContentBlock {
  return { ...createContentBlock(type), props } as ContentBlock;
}
const html = (value: string) => block("html", { html: value });
const richtext = (value: string) => block("richtext", { html: value });
const footer = (props: object = {}) =>
  block("footer", {
    unsubscribeUrl: "{{unsubscribeUrl}}",
    address: "{{physicalAddress}}",
    ...props,
  });

function emailWith(...blocks: ContentBlock[]) {
  const content = createEmptyTemplateContent();
  content.body[0]!.children[0]!.children[0]!.children = blocks;
  return content;
}

async function send(
  blocks: ContentBlock[],
  {
    values,
    ...recipient
  }: Partial<Omit<MarketingRecipient, "values">> & { values?: object } = {},
) {
  const email = await prepareMarketingEmail(emailWith(...blocks), {
    physicalAddress,
  });
  return email.forRecipient({
    subject: "Hello",
    ...recipient,
    values: { ...values, unsubscribeUrl },
  });
}

const count = (text: string, part: string) => text.split(part).length - 1;
const track = (url: string) =>
  `https://t.test/c?u=${encodeURIComponent(url)}&s=1`;
const tracked = (url: string) => track(url).replaceAll("&", "&amp;");

describe("unsubscribe link and postal address", () => {
  it.each([
    ["nothing", block("text", { text: "Hi" })],
    ["the tag as plain text", block("text", { text: "{{unsubscribeUrl}}" })],
    [
      "a link in a comment",
      html('<!-- <a href="{{unsubscribeUrl}}">x</a> -->'),
    ],
    [
      "a link only Outlook shows",
      html('<!--[if mso]><a href="{{unsubscribeUrl}}">x</a><![endif]-->'),
    ],
    ["a link with no text", html('<a href="{{unsubscribeUrl}}"></a>')],
    [
      "the tag in another attribute",
      html('<a title="{{unsubscribeUrl}}" href="#">x</a>'),
    ],
    [
      "the tag as another link's parameter",
      html('<a href="https://x.test/?u={{unsubscribeUrl}}">x</a>'),
    ],
    ["a footer without a link", footer({ unsubscribeUrl: "", address: "" })],
  ])("adds a default footer when the body has %s", async (_label, content) => {
    const result = await send([content]);

    expect(result.html).toMatch(
      /<a href="https:\/\/app\.test\/u\?t=abc&amp;l=1"[^>]*>Unsubscribe<\/a>/,
    );
    expect(count(result.html, htmlAddress)).toBe(1);
    expect(result.text).toContain(`Unsubscribe: ${unsubscribeUrl}`);
    expect(result.text).toContain(physicalAddress);
  });

  it.each([
    ["footer", footer()],
    [
      "rich text",
      richtext(
        '<p>{{physicalAddress}} <a href="{{unsubscribeUrl}}">Leave</a></p>',
      ),
    ],
    [
      "single-quoted link",
      html("{{physicalAddress}} <a href='{{ unsubscribeUrl }}'>Leave</a>"),
    ],
    [
      "unquoted link",
      html("{{physicalAddress}} <A HREF={{unsubscribeUrl}}>Leave</A>"),
    ],
    [
      "link with extras around the tag",
      html(
        '{{physicalAddress}} <a href="https://{{unsubscribeUrl}}?source=footer">Leave</a>',
      ),
    ],
  ])("keeps a complete %s as the only one", async (_label, content) => {
    const result = await send([content]);

    expect(count(result.html, unsubscribeHref)).toBe(1);
    expect(count(result.html, htmlAddress)).toBe(1);
    expect(count(result.text, unsubscribeUrl)).toBe(1);
    expect(count(result.text, physicalAddress)).toBe(1);
  });

  it.each(["#", "https://acme.test/leave", "{{unsubscribeUrl}}?source=footer"])(
    "points a footer link of %s at the recipient's page",
    async (url) => {
      const result = await send([footer({ unsubscribeUrl: url })]);

      expect(count(result.html, unsubscribeHref)).toBe(1);
      expect(result.html).not.toContain("acme.test");
      expect(result.text).toContain(`Unsubscribe: ${unsubscribeUrl}`);
      expect(result.text).not.toContain("source=footer");
    },
  );

  it.each([
    FOOTER_ADDRESS_PROMPT,
    "123 Main St, City, ST 12345",
    "",
    undefined,
  ])("fills a footer address of %j", async (address) => {
    const result = await send([footer({ address })]);

    expect(count(result.html, htmlAddress)).toBe(1);
    expect(count(result.html, 'data-block-type="footer"')).toBe(1);
    expect(result.text).toContain(physicalAddress);
    expect(result.html).not.toContain("Main St");
    expect(result.html).not.toContain(FOOTER_ADDRESS_PROMPT);
  });

  it("adds only the address when the link is outside a footer", async () => {
    const result = await send([
      html(
        '<!-- {{physicalAddress}} --><a href="{{unsubscribeUrl}}">Leave</a>',
      ),
    ]);

    expect(count(result.html, unsubscribeHref)).toBe(1);
    expect(result.html).toContain(`>${htmlAddress}</p>`);
    expect(result.text).toBe(`Leave ${unsubscribeUrl}\n${physicalAddress}`);
  });

  it("doesn't count an address that is only in the preheader", async () => {
    const content = emailWith(footer({ address: "" }));
    content.settings.preheader = "{{physicalAddress}}";
    const email = await prepareMarketingEmail(content, { physicalAddress });
    const result = email.forRecipient({
      subject: "",
      values: { unsubscribeUrl },
    });

    expect(result.html).toContain(`>${htmlAddress}</p>`);
  });

  it("keeps an address the author typed", async () => {
    const result = await send([footer({ address: "5 Real Street, Leeds" })]);

    expect(result.html).toContain("5 Real Street, Leeds");
    expect(result.html).not.toContain(htmlAddress);
    expect(result.text).not.toContain(physicalAddress);
  });

  it("refuses to send without an address, a link, or with a hidden footer", async () => {
    await expect(
      prepareMarketingEmail(emailWith(footer()), { physicalAddress: " " }),
    ).rejects.toThrow("postal address");
    await expect(send([html("<!-- oops"), footer()])).rejects.toThrow(
      "unclosed",
    );

    const email = await prepareMarketingEmail(emailWith(footer()), {
      physicalAddress,
    });
    expect(() =>
      email.forRecipient({ subject: "", values: { unsubscribeUrl: "#" } }),
    ).toThrow("unsubscribeUrl");
  });
});

describe("merge values", () => {
  it("escapes each value for where it lands and blanks missing ones", async () => {
    const result = await send(
      [
        block("heading", { text: "Hi {{firstName}}{{lastName}}!", level: 1 }),
        richtext("<h2>Dear {{firstName}}</h2><p>Tom &amp; co</p>"),
        block("button", {
          text: "Go",
          href: "https://x.test/?n={{firstName}}",
        }),
        footer(),
      ],
      {
        subject: "Hi {{firstName}}{{lastName}}",
        values: { firstName: "<b>A&B" },
      },
    );

    expect(result.subject).toBe("Hi <b>A&B");
    expect(result.html).toContain("Hi &lt;b&gt;A&amp;B!");
    expect(result.html).toContain('href="https://x.test/?n=%3Cb%3EA%26B"');
    expect(result.text).toContain("Hi <b>A&B!\nDear <b>A&B\n\nTom & co");
    expect(result.text).toContain("Go: https://x.test/?n=%3Cb%3EA%26B");
  });

  it("keeps line breaks out of the subject", async () => {
    const { subject } = await send([footer()], {
      subject: "Hi {{firstName}}\r\nX: 1",
      values: { firstName: "Ana\r\nBcc: all@x.test" },
    });

    expect(subject).toBe("Hi Ana Bcc: all@x.test X: 1");
  });

  it("doesn't expand a tag that arrives in a value", async () => {
    const result = await send(
      [block("text", { text: "Hi {{firstName}}." }), footer()],
      {
        subject: "{{firstName}}",
        values: { firstName: "{{unsubscribeUrl}}" },
        trackLink: track,
      },
    );

    expect(result.subject).toBe("{{unsubscribeUrl}}");
    expect(result.html).toContain("Hi {{unsubscribeUrl}}.");
    expect(result.text).toContain("Hi {{unsubscribeUrl}}.");
  });

  it.each([
    [
      "unquoted attribute",
      "<i title={{x}}>a</i>",
      '<i title="a onclick=alert(1) &lt;b&gt;">',
    ],
    ["bare tag", "<i {{x}}>a</i>", "<i>"],
    ["attribute name", '<i data-{{x}}="1">a</i>', '<i data-="1">'],
    ["element name", "<{{x}}>a", "&lt;a onclick=alert(1) &lt;b&gt;>a"],
    [
      "unquoted href",
      "<a href={{x}}>a</a>",
      '<a href="a%20onclick%3Dalert(1)%20%3Cb%3E">',
    ],
  ])("can't add markup through an %s", async (_label, source, expected) => {
    const result = await send([html(source), footer()], {
      values: { x: "a onclick=alert(1) <b>" },
    });

    expect(result.html).toContain(expected);
  });

  it("can't turn a single-quoted link into a script", async () => {
    const result = await send([html("<a href='{{x}}'>a</a>"), footer()], {
      values: { x: "javascript:alert(1)" },
    });

    expect(result.html).not.toContain("javascript:");
  });

  it("uses the campaign address over a contact attribute of the same name", async () => {
    const result = await send([footer()], {
      values: { physicalAddress: "fake" },
    });

    expect(result.html).toContain(htmlAddress);
    expect(result.html).not.toContain("fake");
  });
});

describe("link tracking", () => {
  it.each([
    ["double-quoted", '<a href="https://x.test/?a=1&amp;b=2">x</a>'],
    ["unescaped", '<a href="https://x.test/?a=1&b=2">x</a>'],
    ["single-quoted", "<a class='c'href='https://x.test/?a=1&#38;b=2'>x</a>"],
    ["unquoted", "<a href=https://x.test/?a=1&amp;b=2 class=c>x</a>"],
    ["upper-case", '<A\n HREF = " https://x.test/?a=1&amp;b=2 ">x</A>'],
    [
      "after a quoted >",
      '<a title="a > href=no" href="https://x.test/?a=1&amp;b=2">x</a>',
    ],
    ["image map", '<area href="https://x.test/?a=1&amp;b=2">'],
    [
      "Outlook button",
      '<!--[if mso]><v:roundrect href="https://x.test/?a=1&amp;b=2" arcsize="10%"><![endif]-->',
    ],
  ])("passes the decoded URL of a %s link", async (_label, source) => {
    const trackLink = vi.fn(track);
    const result = await send([html(source), footer()], { trackLink });

    expect(trackLink.mock.calls).toEqual([["https://x.test/?a=1&b=2"]]);
    expect(result.html).toContain(
      ` href="${tracked("https://x.test/?a=1&b=2")}"`,
    );
  });

  it("sees merge values already filled in", async () => {
    const trackLink = vi.fn(track);
    await send(
      [
        richtext(
          '<a href="https://x.test/?e={{email}}&amp;b=2">x</a><a href="{{site}}">y</a>',
        ),
        footer(),
      ],
      {
        trackLink,
        values: { email: "a+b@x.test", site: "https://y.test/?a=1&b=2" },
      },
    );

    expect(trackLink.mock.calls).toEqual([
      ["https://x.test/?e=a%2Bb%40x.test&b=2"],
      ["https://y.test/?a=1&b=2"],
    ]);
  });

  it("leaves everything that isn't a web link alone", async () => {
    const trackLink = vi.fn(track);
    const source =
      '<link href="https://f.test/font.css"><img src="https://i.test/a.png" data-href="https://i.test/b">' +
      '<a href="mailto:a@x.test">m</a><a href="tel:+1">t</a><a href="#top">#</a>' +
      '<!-- <a href="https://x.test/old">x</a> --> href="https://x.test/text"';
    const result = await send(
      [html(source), html("<a href='{{unsubscribeUrl}}'>Leave</a>"), footer()],
      { trackLink },
    );

    expect(trackLink).not.toHaveBeenCalled();
    expect(count(result.html, unsubscribeHref)).toBe(2);
    expect(result.html).toContain(
      '<img src="https://i.test/a.png" data-href="https://i.test/b">',
    );
    expect(result.html).toContain('href="mailto:a@x.test"');
  });

  it("tracks block links in HTML and leaves the text version direct", async () => {
    const result = await send(
      [
        block("button", { text: "Go", href: "https://x.test/go" }),
        richtext('<p>See <a href="https://x.test/more">more</a></p>'),
        footer(),
      ],
      { trackLink: track },
    );

    expect(result.html).toContain(tracked("https://x.test/go"));
    expect(result.html).toContain(tracked("https://x.test/more"));
    expect(result.text).toContain(
      "Go: https://x.test/go\nSee more https://x.test/more",
    );
    expect(result.text).not.toContain("t.test");
  });
});

it("adds one open pixel at the end of the body", async () => {
  const result = await send([html("</body>"), footer()], {
    openPixelUrl: "https://t.test/o?a=1&b=2",
  });

  expect(result.html).toMatch(
    /<img src="https:\/\/t\.test\/o\?a=1&amp;b=2" width="1" height="1" alt="" style="display:block"><\/body><\/html>$/,
  );
  expect(count(result.html, "t.test/o")).toBe(1);
  expect((await send([footer()])).html).not.toContain("<img");
});

it("doesn't change the template or how it exports", async () => {
  const content = emailWith(footer({ unsubscribeUrl: "#", address: "" }));
  const before = structuredClone(content);
  const exported = await renderTemplate(content);
  await prepareMarketingEmail(content, { physicalAddress });

  expect(content).toEqual(before);
  expect(await renderTemplate(content)).toEqual(exported);
  expect(exported.html).toContain('href="#"');
});

it("stays fast on markup that never closes", async () => {
  const start = performance.now();
  await send([html(`<a ${'x="1" y=2 '.repeat(20_000)}`), footer()]).catch(
    () => {},
  );
  expect(performance.now() - start).toBeLessThan(2_000);
});
