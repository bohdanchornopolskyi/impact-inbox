import { Heading } from "react-email";
import { TEMPLATE_DEFAULT_COLORS, type HeadingBlock } from "@repo/shared";
import { blockStylesToCss } from "../styles";
import { editableText } from "./block-utils";
import { registerBlock, type RenderContext } from "./content-block-registry";

export function renderHeadingBlock(block: HeadingBlock, context: RenderContext) {
  const { text, level, color, fontSize, fontWeight, lineHeight, textTransform } =
    block.props;
  const headingAs = {
    1: "h1",
    2: "h2",
    3: "h3",
    4: "h4",
    5: "h5",
    6: "h6",
  } as const;

  return (
    <Heading
      key={block.id}
      as={headingAs[level]}
      style={{
        margin:
          typeof block.styles?.width === "number" && block.styles.textAlign === "center"
            ? "0 auto"
            : 0,
        letterSpacing: "-0.6px",
        ...blockStylesToCss(block.styles),
        color: color ?? TEMPLATE_DEFAULT_COLORS.heading,
        fontSize: fontSize ?? 30,
        fontWeight: fontWeight ?? 700,
        lineHeight: lineHeight ?? 1.2,
        textTransform: textTransform ?? undefined,
        fontFamily:
          context.settings.headingFontFamily || context.settings.fontFamily,
      }}
    >
      {editableText(text)}
    </Heading>
  );
}

function renderHeadingBlockText(block: HeadingBlock): string {
  return block.props.text;
}

registerBlock("heading", { html: renderHeadingBlock, text: renderHeadingBlockText });
