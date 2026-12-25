import { createHmac } from "node:crypto";
import { getApiOrigin } from "src/common/api-origin";
import { deriveKey } from "src/common/app-secret";
import { safeEqual } from "src/common/safe-equal";

function sign(key: Buffer, ...parts: string[]): string {
  return createHmac("sha256", key).update(parts.join("\n")).digest("base64url");
}

function isHttpUrl(url: string): boolean {
  return URL.canParse(url) && /^https?:$/.test(new URL(url).protocol);
}

function trackingBase(): string {
  return `${getApiOrigin()}/api/t`;
}

/** Throws a 503 when APP_SECRET is missing. */
export function createTrackingLinks(recipientSendId: string) {
  const key = deriveKey("tracking-links");
  const base = trackingBase();

  return {
    openPixelUrl: `${base}/o/${recipientSendId}/${sign(key, "open", recipientSendId)}`,
    trackLink: (url: string) =>
      isHttpUrl(url)
        ? `${base}/c/${recipientSendId}/${sign(key, "click", recipientSendId, url)}/${Buffer.from(url).toString("base64url")}`
        : url,
  };
}

export function isValidOpen(
  recipientSendId: string,
  signature: string,
): boolean {
  const key = deriveKey("tracking-links");
  return safeEqual(signature, sign(key, "open", recipientSendId));
}

/** Returns the original URL, or null unless the signature covers it. */
export function readClickUrl(
  recipientSendId: string,
  signature: string,
  encodedUrl: string,
): string | null {
  const url = Buffer.from(encodedUrl, "base64url").toString();
  const expected = sign(
    deriveKey("tracking-links"),
    "click",
    recipientSendId,
    url,
  );
  return safeEqual(signature, expected) && isHttpUrl(url) ? url : null;
}

/** Finds the original URL in a click link we made for this recipient. */
export function readClickLink(
  recipientSendId: string,
  link: string,
): string | null {
  const prefix = `${trackingBase()}/c/${recipientSendId}/`;
  if (!link.startsWith(prefix)) {
    return null;
  }
  const [signature = "", encodedUrl = ""] = link
    .slice(prefix.length)
    .split(/[/?#]/);
  return readClickUrl(recipientSendId, signature, encodedUrl);
}
