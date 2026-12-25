/** Matches the limit that the template, campaign and newsletter schemas put on names. */
const NAME_MAX_LENGTH = 255;

/** Shortens the name, never the suffix, when both don't fit. */
export function nameWithSuffix(name: string, suffix: string): string {
  const room = NAME_MAX_LENGTH - suffix.length;
  return `${name.length > room ? name.slice(0, room).trimEnd() : name}${suffix}`;
}

export function copyName(name: string): string {
  return nameWithSuffix(name, " (copy)");
}
