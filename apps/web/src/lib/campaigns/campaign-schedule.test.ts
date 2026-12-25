import { afterEach, describe, expect, it, vi } from "vitest";
import { formatWithTimeZone, scheduledAtFromPicker } from "./campaign-schedule";

function utc(timeZone: string, date: string, time: string) {
  vi.stubEnv("TZ", timeZone);
  return scheduledAtFromPicker(date, time).toISOString();
}

afterEach(() => vi.unstubAllEnvs());

describe("scheduledAtFromPicker", () => {
  it("reads the picked time in the local time zone", () => {
    expect(utc("America/New_York", "2026-01-15", "09:30")).toBe(
      "2026-01-15T14:30:00.000Z",
    );
    expect(utc("Asia/Tokyo", "2026-01-15", "08:00")).toBe(
      "2026-01-14T23:00:00.000Z",
    );
  });

  it("follows daylight saving time", () => {
    expect(utc("Europe/Berlin", "2026-03-28", "09:00")).toBe(
      "2026-03-28T08:00:00.000Z",
    );
    expect(utc("Europe/Berlin", "2026-03-29", "09:00")).toBe(
      "2026-03-29T07:00:00.000Z",
    );
  });
});

describe("formatWithTimeZone", () => {
  it("names the time zone", () => {
    const formatted = formatWithTimeZone(
      "2026-01-15T14:30:00.000Z",
      "America/New_York",
    ).replace(/\s/g, " ");
    expect(formatted).toBe("Jan 15, 2026, 9:30 AM EST, America/New_York");
  });
});
