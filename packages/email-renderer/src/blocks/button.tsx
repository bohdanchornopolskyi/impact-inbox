import { Button, Section } from "react-email";
import {
  DEFAULT_TEMPLATE_SETTINGS,
  TEMPLATE_DEFAULT_COLORS,
  type ButtonBlock,
} from "@repo/shared";
import { blockStylesToCss } from "../styles";
import { registerBlock, type RenderContext } from "./content-block-registry";

export function renderButtonBlock(block: ButtonBlock, context: RenderContext) {
  const {
    text,
    href,
    backgroundColor,
    textColor,
    borderRadius,
    borderWidth,
    borderColor,
    fontSize,
    fullWidth,
    paddingX,
    paddingY,
  } = block.props;
  const { settings } = context;
  const fill =
    backgroundColor ??
    settings.linkColor ??
    TEMPLATE_DEFAULT_COLORS.buttonBackground;
  const outline = settings.buttonStyle === "outline" && fill !== "transparent";

  return (
    <Section key={block.id} style={blockStylesToCss(block.styles)}>
      <Button
        href={href}
        style={{
          backgroundColor: outline ? "transparent" : fill,
          color: outline
            ? fill
            : (textColor ?? TEMPLATE_DEFAULT_COLORS.buttonText),
          borderRadius: `${borderRadius ?? settings.buttonRadius ?? DEFAULT_TEMPLATE_SETTINGS.buttonRadius}px`,
          borderWidth: borderWidth ?? (outline ? 1 : 0),
          borderColor: borderColor ?? (outline ? fill : "transparent"),
          borderStyle: "solid",
          fontSize: fontSize ?? 14,
          fontWeight: 600,
          fontFamily: settings.fontFamily,
          padding: `${paddingY ?? 13}px ${paddingX ?? 24}px`,
          display: fullWidth ? "block" : "inline-block",
          width: fullWidth ? "100%" : undefined,
          textAlign: "center",
          boxSizing: "border-box",
        }}
      >
        {text}
      </Button>
    </Section>
  );
}

function renderButtonBlockText(block: ButtonBlock): string {
  return `${block.props.text}: ${block.props.href}`;
}

registerBlock("button", { html: renderButtonBlock, text: renderButtonBlockText });
