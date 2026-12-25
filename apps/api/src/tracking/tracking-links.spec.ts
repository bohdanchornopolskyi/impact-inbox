import {
  createTrackingLinks,
  isValidOpen,
  readClickLink,
  readClickUrl,
} from "./tracking-links";

const url = "https://shop.test/a?b=1&c=é#top";
const originalSecret = process.env.APP_SECRET;

/** The parts of a link after /api/t/<kind>/. */
const partsOf = (link: string) =>
  new URL(link).pathname.split("/").slice(4) as [string, string, string];

describe("tracking links", () => {
  beforeEach(() => {
    process.env.APP_SECRET = "tracking-links-spec-tracking-links-spec";
  });
  afterAll(() => {
    process.env.APP_SECRET = originalSecret ?? "";
  });

  it("reads back the URL it signed", () => {
    const link = createTrackingLinks("send-1").trackLink(url);
    expect(readClickUrl(...partsOf(link))).toBe(url);
    expect(readClickLink("send-1", link)).toBe(url);
    expect(readClickLink("send-2", link)).toBeNull();
    expect(readClickLink("send-1", url)).toBeNull();
  });

  it("refuses a changed URL, recipient, signature or key", () => {
    const [id, signature, encoded] = partsOf(
      createTrackingLinks("send-1").trackLink(url),
    );
    const evil = Buffer.from("https://evil.test").toString("base64url");
    expect(readClickUrl(id, signature, evil)).toBeNull();
    expect(readClickUrl("send-2", signature, encoded)).toBeNull();
    expect(readClickUrl(id, "", encoded)).toBeNull();
    expect(readClickUrl(id, `${signature.slice(0, -2)}xx`, encoded)).toBeNull();
    process.env.APP_SECRET = "another-secret-another-secret-another-secret";
    expect(readClickUrl(id, signature, encoded)).toBeNull();
  });

  it("keeps open and click signatures apart", () => {
    const links = createTrackingLinks("send-1");
    const [id, openSignature] = partsOf(links.openPixelUrl);
    const [, clickSignature] = partsOf(links.trackLink(url));
    expect(isValidOpen(id, openSignature)).toBe(true);
    expect(isValidOpen("send-2", openSignature)).toBe(false);
    expect(isValidOpen(id, clickSignature)).toBe(false);
  });

  it.each(["javascript:alert(1)", "mailto:a@b.test", "https://", "/path"])(
    "leaves %s untracked",
    (target) => {
      expect(createTrackingLinks("send-1").trackLink(target)).toBe(target);
    },
  );
});
