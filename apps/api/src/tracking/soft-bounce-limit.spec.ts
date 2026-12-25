import { reachesSoftBounceLimit, type FailureRecord } from "./soft-bounce-limit";

const at = (minute: number) => new Date(Date.UTC(2030, 0, 1, 10, minute));

/** Sent and bounced minutes. The id is the bounce minute. */
const bounce = (
  sent: number,
  bounced: number,
  bounceType: FailureRecord["bounceType"] = "soft",
): FailureRecord => ({
  id: String(bounced),
  bounceType,
  sentAt: at(sent),
  occurredAt: at(bounced),
});

describe("reachesSoftBounceLimit", () => {
  const three = [bounce(0, 1), bounce(2, 3), bounce(4, 5)];

  it("is reached by the third soft bounce", () => {
    expect(reachesSoftBounceLimit(three.slice(0, 1), "1")).toBe(false);
    expect(reachesSoftBounceLimit(three.slice(0, 2), "3")).toBe(false);
    expect(reachesSoftBounceLimit(three, "5")).toBe(true);
  });

  it("is reached when the third report arrives out of order", () => {
    expect(reachesSoftBounceLimit(three, "3")).toBe(true);
  });

  it("needs three more after an admin clears the suppression", () => {
    const cleared = [...three, bounce(10, 11), bounce(12, 13)];
    expect(reachesSoftBounceLimit(cleared, "11")).toBe(false);
    expect(reachesSoftBounceLimit(cleared, "13")).toBe(false);
    const again = [...cleared, bounce(14, 15)];
    expect(reachesSoftBounceLimit(again, "15")).toBe(true);
  });

  it("starts over after a hard bounce or complaint", () => {
    for (const type of ["hard", null] as const) {
      const history = [
        bounce(0, 1),
        bounce(2, 3),
        bounce(4, 5, type),
        bounce(10, 11),
      ];
      expect(reachesSoftBounceLimit(history, "11")).toBe(false);
    }
  });

  it("ignores emails sent before the suppression that bounce later", () => {
    const history = [...three, bounce(4, 6), bounce(4, 7), bounce(10, 11)];
    expect(reachesSoftBounceLimit(history, "11")).toBe(false);
  });
});
