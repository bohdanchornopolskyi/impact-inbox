import { describe, expect, it } from "vitest";
import { resolveMergeTagsInHtml, resolveMergeTagsInText } from "./merge-tags";

const values = {
  firstName: "Ana <b>",
  lastName: null,
  email: "ana+news@example.test",
  unsubscribeUrl: "https://example.test/u?a=1&b=2",
  unsafe: "javascript:alert(1)",
};

describe("resolveMergeTagsInText", () => {
  it("fills values, falls back, and blanks what is missing", () => {
    expect(
      resolveMergeTagsInText(
        "Hi {{firstName}} {{lastName|friend}}{{ unknown }}{{constructor}}!",
        values,
      ),
    ).toBe("Hi Ana <b> friend!");
  });
});

describe("resolveMergeTagsInHtml", () => {
  it("escapes values in body text and leaves the author's fallback alone", () => {
    expect(
      resolveMergeTagsInHtml(
        "<p>{{firstName}} {{lastName|you &amp; yours}}</p>",
        values,
      ),
    ).toBe("<p>Ana &lt;b&gt; you &amp; yours</p>");
  });

  it("encodes values inside a link but keeps a whole-URL tag usable", () => {
    expect(
      resolveMergeTagsInHtml(
        '<a href="https://x.test/?e={{email}}">a</a><a href="{{unsubscribeUrl}}">b</a>',
        values,
      ),
    ).toBe(
      '<a href="https://x.test/?e=ana%2Bnews%40example.test">a</a><a href="https://example.test/u?a=1&amp;b=2">b</a>',
    );
  });

  it("never lets a value turn a link into a script", () => {
    expect(resolveMergeTagsInHtml('<a href="{{unsafe}}">x</a>', values)).toBe(
      '<a href="javascript%3Aalert(1)">x</a>',
    );
  });

  it("does not expand tags that arrive inside a value", () => {
    expect(
      resolveMergeTagsInHtml("<p>{{a}}</p>", { a: "{{b}}", b: "leak" }),
    ).toBe("<p>{{b}}</p>");
  });
});
