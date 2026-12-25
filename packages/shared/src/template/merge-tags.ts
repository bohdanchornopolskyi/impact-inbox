export const CONTACT_MERGE_TAGS = [
  { tag: "firstName", label: "First name", description: "Contact first name" },
  { tag: "lastName", label: "Last name", description: "Contact last name" },
  { tag: "email", label: "Email", description: "Contact email address" },
] as const;

export const RESERVED_MERGE_TAGS = [
  {
    tag: "unsubscribeUrl",
    label: "Unsubscribe URL",
    description: "Preference page for this recipient",
  },
  {
    tag: "physicalAddress",
    label: "Physical address",
    description: "CAN-SPAM postal address",
  },
  {
    tag: "listName",
    label: "List name",
    description: "Campaign audience list name",
  },
  {
    tag: "workspaceName",
    label: "Workspace name",
    description: "Workspace display name",
  },
  {
    tag: "currentYear",
    label: "Current year",
    description: "Send-time calendar year",
  },
] as const;

export type ContactMergeTag = (typeof CONTACT_MERGE_TAGS)[number]["tag"];
export type ReservedMergeTag = (typeof RESERVED_MERGE_TAGS)[number]["tag"];

export const ALL_MERGE_TAGS = [...CONTACT_MERGE_TAGS, ...RESERVED_MERGE_TAGS];

export const PHASE2_KNOWN_MERGE_TAG_NAMES = new Set<string>([
  ...CONTACT_MERGE_TAGS.map((entry) => entry.tag),
  ...RESERVED_MERGE_TAGS.map((entry) => entry.tag),
]);

const MERGE_TAG_PATTERN = /\{\{([^{}]+)\}\}/g;

export function extractMergeTagNames(text: string): string[] {
  const names: string[] = [];
  for (const match of text.matchAll(MERGE_TAG_PATTERN)) {
    const name = match[1]?.split("|")[0]?.trim();
    if (name) {
      names.push(name);
    }
  }
  return names;
}

export function findUnknownMergeTags(
  texts: string[],
  knownTags: ReadonlySet<string> = PHASE2_KNOWN_MERGE_TAG_NAMES,
): string[] {
  const unknown = new Set<string>();

  for (const text of texts) {
    for (const tag of extractMergeTagNames(text)) {
      if (!knownTags.has(tag)) {
        unknown.add(tag);
      }
    }
  }

  return [...unknown].sort();
}

export function formatMergeTag(tag: string, fallback?: string): string {
  const value = fallback?.trim();
  if (!value) {
    return `{{${tag}}}`;
  }

  return `{{${tag}|${value}}}`;
}

export type MergeTagValues = Readonly<Record<string, string | null | undefined>>;

const HREF_OR_MERGE_TAG_PATTERN = /(\shref=")([^"]*)"|\{\{([^{}]+)\}\}/g;
const ABSOLUTE_URL_PATTERN = /^(https?:\/\/|mailto:|tel:|#)/i;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function resolveTag(
  inner: string,
  values: MergeTagValues,
  encode: (value: string) => string,
): string {
  const separator = inner.indexOf("|");
  const name = (separator < 0 ? inner : inner.slice(0, separator)).trim();
  const value = Object.hasOwn(values, name) ? values[name] : undefined;

  if (value) {
    return encode(value);
  }
  return separator < 0 ? "" : inner.slice(separator + 1).trim();
}

/** Fills merge tags in plain text such as a subject. Missing values render blank. */
export function resolveMergeTagsInText(
  text: string,
  values: MergeTagValues,
): string {
  return text.replace(MERGE_TAG_PATTERN, (_match, inner: string) =>
    resolveTag(inner, values, (value) => value),
  );
}

/** Fills merge tags in rendered email HTML, escaping each value for where it lands. */
export function resolveMergeTagsInHtml(
  html: string,
  values: MergeTagValues,
): string {
  return html.replace(
    HREF_OR_MERGE_TAG_PATTERN,
    (_match, hrefStart?: string, url?: string, inner?: string) => {
      if (hrefStart === undefined || url === undefined) {
        return resolveTag(inner ?? "", values, escapeHtml);
      }

      const resolved = url.replace(
        MERGE_TAG_PATTERN,
        (_tag, tagInner: string, offset: number) =>
          resolveTag(tagInner, values, (value) =>
            offset === 0 && ABSOLUTE_URL_PATTERN.test(value)
              ? escapeHtml(value)
              : encodeURIComponent(value),
          ),
      );
      return `${hrefStart}${resolved}"`;
    },
  );
}
