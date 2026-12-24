import { z } from "zod";

export const LINK_SCHEMES = ["http", "https", "mailto", "tel", "sms"];
const LINK_PROTOCOLS = new Set(LINK_SCHEMES.map((scheme) => `${scheme}:`));
const MERGE_TAG = /\{\{([^{}|]+)(?:\|([^{}]*))?\}\}/g;
const LEADING_MERGE_TAG = /^\{\{[^{}|]+\}\}(?=$|[/?#])/;
const BARE_DOMAIN = /^[^\s/:?#@{}]+\.[^\s/:?#@{}]+(?=$|[/?#])/;

/** An absolute link with a safe scheme, or one whose address starts with a merge tag. */
export function isLinkHref(value: string): boolean {
  if (LEADING_MERGE_TAG.test(value)) {
    return true;
  }

  // Fallbacks reach the sent email as typed, so the scheme check must see them.
  const resolved = value.replace(
    MERGE_TAG,
    (_match, _name: string, fallback?: string) => fallback?.trim() || "tag",
  );
  try {
    return LINK_PROTOCOLS.has(new URL(resolved).protocol);
  } catch {
    return false;
  }
}

/** Turns typed text into a valid link, adding https:// to a bare domain. */
export function normalizeLinkHref(raw: string): string | null {
  const value = raw.trim();
  if (isLinkHref(value)) {
    return value;
  }

  const withScheme = `https://${value}`;
  return BARE_DOMAIN.test(value) && isLinkHref(withScheme) ? withScheme : null;
}

export const linkHrefSchema = z.string().refine(isLinkHref, "Invalid link");
