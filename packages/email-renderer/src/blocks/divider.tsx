import { Hr, Section } from "react-email";
import { TEMPLATE_DEFAULT_COLORS, type DividerBlock } from "@repo/shared";
import { blockStylesToCss } from "../styles";
import { registerBlock } from "./content-block-registry";

export function renderDividerBlock(block: DividerBlock) {
  const { color, thickness, style, width } = block.props;

  return (
    <Section key={block.id} style={blockStylesToCss(block.styles)}>
      <Hr
        style={{
          margin: 0,
          border: "none",
          borderTop: `${thickness ?? 1}px ${style ?? "solid"} ${color ?? TEMPLATE_DEFAULT_COLORS.divider}`,
          width: typeof width === "number" ? `${width}px` : width ?? "100%",
          maxWidth: "100%",
        }}
      />
    </Section>
  );
}

function renderDividerBlockText(): string {
  return "---";
}

registerBlock("divider", { html: renderDividerBlock, text: renderDividerBlockText });
