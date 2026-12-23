import {
  getBlockTypeLabel,
  type ContentBlock,
  type TemplateBlockType,
  type TemplateContentData,
} from "@repo/shared";

export type LayersTreeNode = {
  id: string;
  label: string;
  excerpt?: string;
  type: TemplateBlockType;
  children?: LayersTreeNode[];
  columnId?: string;
};

const EXCERPT_MAX_LENGTH = 60;

const HTML_ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
};

function htmlToText(html: string): string {
  return html
    .replace(/<(style|script)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<[^>]+>/gi, " ")
    .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/g, (entity) => HTML_ENTITIES[entity]!);
}

function blockText(block: ContentBlock): string | undefined {
  switch (block.type) {
    case "heading":
    case "text":
    case "button":
      return block.props.text;
    case "richtext":
    case "html":
      return htmlToText(block.props.html);
    case "image":
    case "logo":
    case "video":
      return block.props.alt;
    case "table":
      return block.props.columns.map((column) => column.header).join(", ");
    case "footer":
      return (
        block.props.companyName || block.props.address || block.props.copyright
      );
    default:
      return undefined;
  }
}

function blockExcerpt(block: ContentBlock): string | undefined {
  const text = blockText(block)?.replace(/\s+/g, " ").trim();
  return text?.slice(0, EXCERPT_MAX_LENGTH) || undefined;
}

export function buildLayersTree(content: TemplateContentData): LayersTreeNode[] {
  return content.body.map((section) => ({
    id: section.id,
    label: getBlockTypeLabel("section"),
    type: section.type,
    children: section.children.map((row) => ({
      id: row.id,
      label: getBlockTypeLabel("row"),
      type: row.type,
      children: row.children.map((column) => ({
        id: column.id,
        label: getBlockTypeLabel("column"),
        type: column.type,
        columnId: column.id,
        children: column.children.map((child) => ({
          id: child.id,
          label: getBlockTypeLabel(child.type),
          excerpt: blockExcerpt(child),
          type: child.type,
          columnId: column.id,
        })),
      })),
    })),
  }));
}

export function getLayersTreeKey(content: TemplateContentData): string {
  return JSON.stringify(buildLayersTree(content));
}
