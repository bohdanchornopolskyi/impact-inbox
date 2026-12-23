const EMAIL_SAFE_FONTS = [
  { value: "Arial, Helvetica, sans-serif", label: "Arial" },
  { value: "Helvetica, Arial, sans-serif", label: "Helvetica" },
  { value: "Verdana, Geneva, sans-serif", label: "Verdana" },
  { value: "Tahoma, Verdana, sans-serif", label: "Tahoma" },
  { value: "'Trebuchet MS', Tahoma, sans-serif", label: "Trebuchet MS" },
  { value: "Georgia, 'Times New Roman', serif", label: "Georgia" },
  { value: "'Times New Roman', Times, serif", label: "Times New Roman" },
  { value: "'Courier New', Courier, monospace", label: "Courier New" },
];

function firstFamily(font: string): string {
  return (font.split(",")[0] ?? "").replace(/["']/g, "").trim();
}

/** Email-safe fonts, plus the current stack when it isn't one of them. */
export function fontOptions(current: string) {
  if (!current || EMAIL_SAFE_FONTS.some((font) => font.value === current)) {
    return EMAIL_SAFE_FONTS;
  }
  return [
    { value: current, label: `${firstFamily(current) || current} (custom)` },
    ...EMAIL_SAFE_FONTS,
  ];
}

export function isWebFont(font: string): boolean {
  const family = firstFamily(font).toLowerCase();
  return (
    family.length > 0 &&
    !EMAIL_SAFE_FONTS.some(({ label }) => label.toLowerCase() === family)
  );
}
