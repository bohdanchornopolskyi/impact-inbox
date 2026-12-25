import { editionName } from "./newsletters.service";

jest.mock("@repo/email-renderer", () => ({}));

describe("editionName", () => {
  const date = new Date("2026-03-05T23:30:00Z");

  it("adds the UTC date to the newsletter name", () => {
    expect(editionName("Weekly digest", date)).toBe(
      "Weekly digest, Mar 5, 2026",
    );
  });

  it("keeps the longest newsletter name within the campaign limit", () => {
    const name = editionName("x".repeat(255), date);
    expect(name).toHaveLength(255);
    expect(name).toMatch(/x, Mar 5, 2026$/);
  });
});
