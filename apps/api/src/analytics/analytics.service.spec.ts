import { withUnknowns } from "src/analytics/analytics.service";

const counts = {
  recipients: 10,
  sent: 10,
  failed: 0,
  reportedSends: 10,
  delivered: 8,
  uniqueOpens: 4,
  uniqueClicks: 1,
  bounces: 2,
  complaints: 0,
  unsubscribes: 0,
};

describe("withUnknowns", () => {
  it("keeps every count once the provider reports", () => {
    expect(withUnknowns(counts)).toEqual(counts);
  });

  it("doesn't show 0 when the provider reports nothing", () => {
    expect(
      withUnknowns({ ...counts, reportedSends: 0, delivered: 0, bounces: 0 }),
    ).toMatchObject({ delivered: null, bounces: null, complaints: null });
  });

  it("only trusts 0 delivered when every email bounced", () => {
    expect(withUnknowns({ ...counts, delivered: 0 }).delivered).toBeNull();
    expect(
      withUnknowns({ ...counts, delivered: 0, bounces: 10 }).delivered,
    ).toBe(0);
  });
});
