import { TEMPLATE_DEFAULT_COLORS } from "../constants/template";

const MIN_TEXT_CONTRAST = 4.5;

function parseHex(color: string): [number, number, number] | null {
  const hex = color.trim().replace(/^#/, "");
  const full = /^[\da-f]{3}$/i.test(hex) ? hex.replace(/./g, "$&$&") : hex;
  if (!/^[\da-f]{6}$/i.test(full)) {
    return null;
  }
  return [0, 2, 4].map((start) =>
    Number.parseInt(full.slice(start, start + 2), 16),
  ) as [number, number, number];
}

function luminance(rgb: [number, number, number]): number {
  const [red, green, blue] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG contrast ratio, or null when either color isn't an opaque hex value. */
export function contrastRatio(first: string, second: string): number | null {
  const a = parseHex(first);
  const b = parseHex(second);
  if (!a || !b) {
    return null;
  }
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (light + 0.05) / (dark + 0.05);
}

/** The color itself, or the light default when that reads better on the background. */
export function readableTextColor(color: string, background: string): string {
  const light = TEMPLATE_DEFAULT_COLORS.contentBackground;
  const contrast = contrastRatio(color, background);
  const lightContrast = contrastRatio(light, background) ?? 0;
  return contrast !== null &&
    contrast < MIN_TEXT_CONTRAST &&
    lightContrast > contrast
    ? light
    : color;
}
