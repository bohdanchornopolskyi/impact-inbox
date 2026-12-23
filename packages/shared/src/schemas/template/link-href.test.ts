import { describe, expect, it } from "vitest";
import { isLinkHref, normalizeLinkHref } from "./link-href";

describe("isLinkHref", () => {
  it.each([
    "https://example.com",
    "mailto:hi@example.com",
    "{{unsubscribeUrl}}",
    "{{unsubscribeUrl}}?source=footer",
    "https://example.com/?e={{email}}",
    "https://{{domain}}/shop",
    "{{site|https://example.com}}",
  ])("accepts %s", (href) => {
    expect(isLinkHref(href)).toBe(true);
  });

  it.each([
    "",
    "https://",
    "example.com",
    "javascript:alert(1)",
    " JavaScript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,hi",
    "{{site|javascript:alert(1)}}",
    "{{site}}javascript:alert(1)",
    "java{{site}}script:alert(1)",
  ])("rejects %j", (href) => {
    expect(isLinkHref(href)).toBe(false);
  });
});

describe("normalizeLinkHref", () => {
  it("adds https:// to a bare domain", () => {
    expect(normalizeLinkHref(" example.com/shop?a=1 ")).toBe(
      "https://example.com/shop?a=1",
    );
  });

  it("keeps valid links as typed", () => {
    expect(normalizeLinkHref("{{unsubscribeUrl}}")).toBe("{{unsubscribeUrl}}");
    expect(normalizeLinkHref("http://example.com")).toBe("http://example.com");
  });

  it.each(["shop", "hi@example.com", "javascript:alert(1.2)", "{{first.name"])(
    "leaves %s unresolved",
    (raw) => {
      expect(normalizeLinkHref(raw)).toBeNull();
    },
  );
});
