import {
  CANVAS_BODY_ATTR,
  createContentBlock,
  createEmptyTemplateContent,
  escapeHtml,
  extractMergeTagNames,
  isPlaceholderAddress,
  resolveMergeTagsInHtml,
  resolveMergeTagsInText,
  walkContentBlocks,
  type ContentBlock,
  type FooterBlock,
  type MergeTagValues,
  type TemplateContentData,
} from "@repo/shared";
import { toPlainText } from "react-email";
import { renderTemplateToHtml, renderTemplateToText } from "./render-template";

export type MarketingRecipient = {
  subject: string;
  values: MergeTagValues & { unsubscribeUrl: string };
  /** Receives each http(s) link with merge tags filled in; returns the URL to use instead. */
  trackLink?: (url: string) => string;
  openPixelUrl?: string;
};

export type MarketingMessage = { subject: string; html: string; text: string };

export type PreparedMarketingEmail = {
  forRecipient: (recipient: MarketingRecipient) => MarketingMessage;
};

const UNSUBSCRIBE_TAG = "{{unsubscribeUrl}}";
const ADDRESS_TAG = "{{physicalAddress}}";
const MERGE_TAG = /\{\{[^{}]*\}\}/g;
const HTTP_URL = /^https?:\/\//i;

// Authors add a scheme or query around the tag, which would break the recipient's URL.
const UNSUBSCRIBE_HREF =
  /^(?:https?:\/\/)?\{\{\s*unsubscribeUrl\s*(?:\|[^{}]*)?\}\}/i;
const UNSUBSCRIBE_IN_TEXT =
  /(?:https?:\/\/)?\{\{\s*unsubscribeUrl\s*(?:\|[^{}]*)?\}\}(?:[?&/#]\S*)?/g;
const URL_IN_TEXT = /((?:https?:\/\/|mailto:)(?:\{\{[^{}]*\}\}|[^\s{}])+)/i;

// Comments, raw-text elements, then start tags. The lookaheads keep it from backtracking.
const HTML_TOKEN =
  /<!--[\s\S]*?(?:-->|$)|<(style|script|title|textarea)\b[\s\S]*?(?:<\/\1|$)|<([a-z][^\s/>]*)(?=[\s/>])((?:[^>=]|=\s*(?:"[^"]*"|'[^']*'|[^\s"'>][^\s>]*(?=[\s>])|(?=>)))*)>/gi;
const HTML_ATTRIBUTE =
  /\s*(?:\{\{[^{}]*\}\}|([^\s=/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|((?:\{\{[^{}]*\}\}|[^\s>])+)))/g;

// Surrounds each trackable href, so splitting on it puts those hrefs at odd indexes.
const LINK_MARK = "\u0000";

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function decodeHtml(value: string): string {
  return value.replace(
    /&(?:#x([\da-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi,
    (entity, hex?: string, decimal?: string, name?: string) => {
      if (name) {
        return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
      }
      const code = hex ? parseInt(hex, 16) : Number(decimal);
      return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    },
  );
}

function hasTag(text: string, name: string): boolean {
  return extractMergeTagNames(text).includes(name);
}

/** Double-quotes attributes that hold merge tags and marks the hrefs to track. */
function markLinks(html: string, onUnsubscribeLink?: () => void): string {
  return html.replace(
    HTML_TOKEN,
    (
      token: string,
      _rawText: string | undefined,
      tagName: string | undefined,
      attributes: string,
      offset: number,
    ) => {
      if (/^<!--\[if/i.test(token)) {
        return `<!--${markLinks(token.slice(4))}`;
      }
      if (!tagName) {
        return token;
      }

      const isAnchor = /^(?:a|area)$/i.test(tagName);
      const isLink = isAnchor || /^v:/i.test(tagName);
      const marked = attributes.replace(
        HTML_ATTRIBUTE,
        (
          match: string,
          name?: string,
          double?: string,
          single?: string,
          bare?: string,
        ) => {
          if (!name) {
            return "";
          }
          const value = (double ?? single ?? bare ?? "").replaceAll(
            '"',
            "&quot;",
          );
          if (name.toLowerCase() !== "href") {
            return match.includes("{{")
              ? ` ${name.replace(MERGE_TAG, "")}="${value}"`
              : match;
          }

          const href = value.trim();
          if (UNSUBSCRIBE_HREF.test(href)) {
            const isEmpty = /^\s*<\/a/i.test(html.slice(offset + token.length));
            if (isAnchor && !isEmpty) {
              onUnsubscribeLink?.();
            }
            return ` href="${UNSUBSCRIBE_TAG}"`;
          }
          return isLink && !hasTag(href, "unsubscribeUrl")
            ? `${LINK_MARK}${href}${LINK_MARK}`
            : ` href="${href}"`;
        },
      );
      return `<${tagName.replace(MERGE_TAG, "")}${marked}>`;
    },
  );
}

async function compileHtml(content: TemplateContentData) {
  const html = (await renderTemplateToHtml(content))
    .replaceAll(LINK_MARK, "")
    // A tag right after "<" would let a merge value name an element.
    .replace(/<(?=\/?\{\{)/g, "&lt;");
  let hasUnsubscribeLink = false;
  const parts = markLinks(html, () => {
    hasUnsubscribeLink = true;
  }).split(LINK_MARK);
  // The hidden preheader sits before the canvas body and doesn't count as shown.
  const shownText = html
    .slice(html.indexOf(CANVAS_BODY_ATTR))
    .replace(HTML_TOKEN, "");

  return {
    parts,
    hasUnsubscribeLink,
    hasAddressTag: hasTag(shownText, "physicalAddress"),
  };
}

function footersIn(content: TemplateContentData): FooterBlock[] {
  const footers: FooterBlock[] = [];
  walkContentBlocks(content, ({ block }) => {
    if (block.type === "footer") {
      footers.push(block);
    }
  });
  return footers;
}

function appendFooter(
  content: TemplateContentData,
  props: FooterBlock["props"],
): void {
  const section = createEmptyTemplateContent().body[0]!;
  const footer = createContentBlock("footer") as FooterBlock;
  const { fontSize, textColor, align } = footer.props;
  section.children[0]!.children[0]!.children = [
    { ...footer, props: { fontSize, textColor, align, ...props } },
  ];
  content.body.push(section);
}

function htmlToText(html: string): string {
  // toPlainText upper-cases headings, which would rename the merge tags in them.
  return toPlainText(html.replace(/<(\/?)h[1-6]\b/gi, "<$1p"));
}

function compileText(content: TemplateContentData, hasOwnAddress: boolean) {
  const textContent = structuredClone(content);
  walkContentBlocks(textContent, ({ column, block, blockIndex }) => {
    if (block.type === "html" || block.type === "richtext") {
      column.children[blockIndex] = {
        id: block.id,
        type: "text",
        props: { text: htmlToText(block.props.html) },
      } satisfies ContentBlock;
    }
  });

  let text = renderTemplateToText(textContent).replace(
    UNSUBSCRIBE_IN_TEXT,
    UNSUBSCRIBE_TAG,
  );
  const outsideUrls = text
    .split(URL_IN_TEXT)
    .filter((_part, index) => index % 2 === 0)
    .join(" ");
  if (!hasTag(outsideUrls, "unsubscribeUrl")) {
    text += `\n\nUnsubscribe: ${UNSUBSCRIBE_TAG}`;
  }
  if (!hasOwnAddress && !hasTag(outsideUrls, "physicalAddress")) {
    text += `\n\n${ADDRESS_TAG}`;
  }
  return text.split(URL_IN_TEXT);
}

/** Fills an HTML-escaped href and returns the plain URL. */
function resolveHref(href: string, values: MergeTagValues): string {
  const attribute = resolveMergeTagsInHtml(` href="${href}"`, values);
  return decodeHtml(attribute.slice(' href="'.length, -1));
}

/**
 * Renders a template once per campaign. `forRecipient` then fills in one contact
 * without rendering again. Every email gets an unsubscribe link and postal address.
 */
export async function prepareMarketingEmail(
  content: TemplateContentData,
  { physicalAddress }: { physicalAddress: string },
): Promise<PreparedMarketingEmail> {
  const prepared = structuredClone(content);
  const footers = footersIn(prepared);
  for (const { props } of footers) {
    if (props.unsubscribeUrl) {
      props.unsubscribeUrl = UNSUBSCRIBE_TAG;
    }
    if (isPlaceholderAddress(props.address)) {
      props.address = ADDRESS_TAG;
    }
  }
  const hasOwnAddress = footers.some(
    ({ props: { address = "" } }) =>
      !hasTag(address, "physicalAddress") &&
      resolveMergeTagsInText(address, {}).trim() !== "",
  );
  if (
    !hasOwnAddress &&
    (!physicalAddress.trim() || isPlaceholderAddress(physicalAddress))
  ) {
    throw new Error(
      "A marketing email needs a postal address. Add one in workspace settings.",
    );
  }

  let compiled = await compileHtml(prepared);
  const needsAddress = !hasOwnAddress && !compiled.hasAddressTag;
  if (!compiled.hasUnsubscribeLink || needsAddress) {
    if (!compiled.hasUnsubscribeLink) {
      appendFooter(prepared, {
        unsubscribeUrl: UNSUBSCRIBE_TAG,
        unsubscribeLabel: "Unsubscribe",
        address: ADDRESS_TAG,
      });
    } else if (footers[0]) {
      footers[0].props.address = ADDRESS_TAG;
    } else {
      appendFooter(prepared, { address: ADDRESS_TAG });
    }
    compiled = await compileHtml(prepared);
  }
  // An unclosed comment or <style> in an HTML block hides everything after it.
  if (
    !compiled.hasUnsubscribeLink ||
    (!hasOwnAddress && !compiled.hasAddressTag)
  ) {
    throw new Error(
      "The unsubscribe footer is hidden by unclosed markup in an HTML block",
    );
  }

  const htmlParts = compiled.parts;
  const textParts = compileText(prepared, hasOwnAddress);
  const htmlAddress = physicalAddress.trim().replace(/\s*\n\s*/g, ", ");

  return {
    forRecipient({ subject, values, trackLink, openPixelUrl }) {
      if (!HTTP_URL.test(values.unsubscribeUrl)) {
        throw new Error("unsubscribeUrl must be an http(s) URL");
      }
      const textValues = { ...values, physicalAddress };
      const htmlValues = { ...values, physicalAddress: htmlAddress };

      let html = htmlParts
        .map((part, index) => {
          if (index % 2 === 0) {
            return resolveMergeTagsInHtml(part, htmlValues);
          }
          const url = resolveHref(part, htmlValues);
          const target = trackLink && HTTP_URL.test(url) ? trackLink(url) : url;
          return ` href="${escapeHtml(target)}"`;
        })
        .join("");
      if (openPixelUrl) {
        const end = html.lastIndexOf("</body>");
        html = `${html.slice(0, end)}<img src="${escapeHtml(openPixelUrl)}" width="1" height="1" alt="" style="display:block">${html.slice(end)}`;
      }

      const text = textParts
        .map((part, index) =>
          index % 2 === 0
            ? resolveMergeTagsInText(part, textValues)
            : resolveHref(escapeHtml(part), textValues),
        )
        .join("");

      return {
        subject: resolveMergeTagsInText(subject, textValues)
          .replace(/\s+/g, " ")
          .trim(),
        html,
        text,
      };
    },
  };
}
