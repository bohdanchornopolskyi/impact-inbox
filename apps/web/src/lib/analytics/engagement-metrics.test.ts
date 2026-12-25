import { describe, expect, it } from "vitest";
import {
  engagementMetrics,
  formatRate,
  reportsNote,
} from "./engagement-metrics";

const stats = {
  recipients: 1250,
  sent: 1200,
  failed: 50,
  reportedSends: 1200,
  delivered: 1150,
  uniqueOpens: 300,
  uniqueClicks: 60,
  bounces: 50,
  complaints: 0,
  unsubscribes: 1,
};

function find(label: string, overrides: Partial<typeof stats> | object = {}) {
  return engagementMetrics({ ...stats, ...overrides }).find((metric) =>
    metric.label.startsWith(label),
  );
}

describe("formatRate", () => {
  it.each([
    [0, 0, null],
    [0, 10, "0%"],
    [1, 3, "33.3%"],
    [10, 10, "100%"],
    [1, 5000, "<0.1%"],
    [4999, 5000, ">99.9%"],
  ])("formats %d of %d as %s", (count, base, expected) => {
    expect(formatRate(count, base)).toBe(expected);
  });
});

describe("engagementMetrics", () => {
  it("names the base of every rate", () => {
    expect(find("Sent")).toMatchObject({
      value: "1,200",
      note: "96% of 1,250 recipients",
    });
    expect(find("Opens")?.note).toBe("25% of sent emails");
    expect(find("Bounces")?.note).toBe("4.2% of sent emails");
    expect(find("Complaints")).toMatchObject({
      value: "0",
      note: "0% of sent emails",
    });
  });

  it("shows unknown counts as not reported, not 0", () => {
    const unknown = { reportedSends: 0, delivered: null, bounces: null };
    expect(find("Delivered", unknown)).toMatchObject({
      value: "—",
      note: "Not reported",
    });
    expect(find("Bounces", unknown)?.value).toBe("—");
  });

  it("uses only sends with reports as the base when some have none", () => {
    expect(
      find("Delivered", { reportedSends: 1000, delivered: 900 })?.note,
    ).toBe("90% of 1,000 sent with reports");
  });

  it("has no rate without sent emails or recipients", () => {
    const empty = { recipients: 0, sent: 0, uniqueOpens: 0 };
    expect(find("Sent", empty)?.note).toBe("No recipients");
    expect(find("Opens", empty)?.note).toBe("No sent emails");
  });
});

describe("reportsNote", () => {
  it("explains missing, partial and pending reports", () => {
    expect(reportsNote(stats)).toBeNull();
    expect(reportsNote({ ...stats, sent: 0, reportedSends: 0 })).toBeNull();
    expect(reportsNote({ ...stats, reportedSends: 0 })).toContain("SMTP");
    expect(reportsNote({ ...stats, reportedSends: 1000 })).toContain(
      "1,000 of 1,200",
    );
    expect(reportsNote({ ...stats, delivered: null })).toContain("deliveries");
  });
});
