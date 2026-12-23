import type { BrandKitData } from "../schemas/brand-kit";
import type { ContentBlock } from "../schemas/template/blocks/content";
import type { SectionBlock } from "../schemas/template/blocks/layout";
import type { TemplateSettings } from "../schemas/template/settings";
import type { BlockStyles } from "../schemas/template/styles";
import {
  DEFAULT_TEMPLATE_SETTINGS,
  TEMPLATE_BLOCK_DEFINITIONS,
  TEMPLATE_DEFAULT_COLORS,
} from "../constants/template";
import { themeColor } from "../theme-colors";
import { readableTextColor } from "./color-contrast";

const COLOR_PROPS = ["color", "textColor", "backgroundColor", "iconColor"];

/** Starter colors mapped to the template's; any color not listed was chosen by a user. */
function starterPalette(
  settings: TemplateSettings,
  brandKit?: BrandKitData | null,
): Map<string, string> {
  const paper =
    settings.contentBackgroundColor ?? TEMPLATE_DEFAULT_COLORS.contentBackground;
  const text = settings.textColor ?? TEMPLATE_DEFAULT_COLORS.text;
  const ink = readableTextColor(text, paper);
  const isDefault =
    paper.toLowerCase() === TEMPLATE_DEFAULT_COLORS.contentBackground &&
    text.toLowerCase() === TEMPLATE_DEFAULT_COLORS.text;

  const inks = [
    brandKit?.colors?.text,
    TEMPLATE_DEFAULT_COLORS.heading,
    TEMPLATE_DEFAULT_COLORS.text,
    themeColor("--color-neutral-500"),
  ];
  const papers = [
    TEMPLATE_DEFAULT_COLORS.contentBackground,
    themeColor("--color-neutral-50"),
    themeColor("--color-brand-50"),
    themeColor("--color-brand-100"),
    themeColor("--color-brand-200"),
  ];
  const kept = [
    "transparent",
    TEMPLATE_BLOCK_DEFINITIONS.social.defaultProps.backgroundColor,
  ];

  const palette = new Map<string, string>();
  const add = (colors: Array<string | undefined>, target?: string) => {
    for (const color of colors) {
      if (color) {
        const key = color.toLowerCase();
        palette.set(key, isDefault ? key : (target ?? key));
      }
    }
  };
  add(inks, ink);
  add(papers, paper);
  add(kept);
  return palette;
}

/**
 * Fits a platform starter to the template it lands in: starter colors become the
 * template's, and values equal to the old block defaults are dropped so the block
 * inherits. Anything under a background a user picked keeps its colors.
 */
export function adoptTemplateStyles(
  section: SectionBlock,
  settings: TemplateSettings,
  brandKit?: BrandKitData | null,
): SectionBlock {
  const palette = starterPalette(settings, brandKit);
  const paper = palette.get(TEMPLATE_DEFAULT_COLORS.contentBackground);
  const swap = (color: string) => palette.get(color.toLowerCase()) ?? color;
  const isCustom = (color: unknown) =>
    typeof color === "string" && !palette.has(color.toLowerCase());

  function adoptStyles(styles: BlockStyles | undefined) {
    return styles?.backgroundColor
      ? { styles: { ...styles, backgroundColor: swap(styles.backgroundColor) } }
      : {};
  }

  function adoptBlock(block: ContentBlock, keepColors: boolean): ContentBlock {
    const props: Record<string, unknown> = { ...block.props };
    const isText = block.type === "text" || block.type === "richtext";

    if (isText) {
      for (const key of ["fontSize", "lineHeight"] as const) {
        if (props[key] === DEFAULT_TEMPLATE_SETTINGS[key]) {
          delete props[key];
        }
      }
    }
    if (
      block.type === "button" &&
      (props.borderRadius === DEFAULT_TEMPLATE_SETTINGS.buttonRadius ||
        (settings.buttonRadius !== undefined &&
          props.borderRadius === brandKit?.spacing?.buttonBorderRadius))
    ) {
      delete props.borderRadius;
    }
    if (
      keepColors ||
      isCustom(block.styles?.backgroundColor) ||
      isCustom(props.backgroundColor)
    ) {
      return { ...block, props } as ContentBlock;
    }

    if (isText) {
      props.color ??= TEMPLATE_DEFAULT_COLORS.text;
    }
    for (const key of COLOR_PROPS) {
      const color = props[key];
      if (typeof color === "string") {
        props[key] = swap(color);
      }
    }
    if (
      isText &&
      props.color === (settings.textColor ?? TEMPLATE_DEFAULT_COLORS.text)
    ) {
      delete props.color;
    }
    return { ...block, props, ...adoptStyles(block.styles) } as ContentBlock;
  }

  const keepSection =
    Boolean(section.props.backgroundImage) ||
    isCustom(section.styles?.backgroundColor);
  const adopted: SectionBlock = {
    ...section,
    ...(keepSection ? {} : adoptStyles(section.styles)),
    children: section.children.map((row) => {
      const keepRow = keepSection || isCustom(row.styles?.backgroundColor);
      return {
        ...row,
        ...(keepRow ? {} : adoptStyles(row.styles)),
        children: row.children.map((column) => {
          const keepColumn = keepRow || isCustom(column.styles?.backgroundColor);
          return {
            ...column,
            ...(keepColumn ? {} : adoptStyles(column.styles)),
            children: column.children.map((block) =>
              adoptBlock(block, keepColumn),
            ),
          };
        }),
      };
    }),
  };

  if (!keepSection && adopted.styles?.backgroundColor === paper) {
    const { backgroundColor: _, ...styles } = adopted.styles ?? {};
    adopted.styles = styles;
  }
  return adopted;
}
