import { type BounceType } from "@repo/shared";

export const SOFT_BOUNCE_LIMIT = 3;

export type FailureRecord = {
  id: string;
  /** Null for a complaint. */
  bounceType: BounceType | null;
  occurredAt: Date;
  sentAt: Date | null;
};

function countSuppressions(history: FailureRecord[]): number {
  let suppressions = 0;
  let softBounces = 0;
  let lastSuppression: Date | undefined;

  for (const { bounceType, occurredAt, sentAt } of history) {
    // Nothing is sent to a suppressed contact, so a later send means an admin cleared it.
    if (lastSuppression && (!sentAt || sentAt <= lastSuppression)) {
      continue;
    }
    if (bounceType !== "soft" || ++softBounces === SOFT_BOUNCE_LIMIT) {
      suppressions += 1;
      softBounces = 0;
      lastSuppression = occurredAt;
    }
  }
  return suppressions;
}

/** Whether a soft bounce completes a new set of three. Expects history in time order. */
export function reachesSoftBounceLimit(
  history: FailureRecord[],
  eventId: string,
): boolean {
  const before = history.filter(({ id }) => id !== eventId);
  return countSuppressions(history) > countSuppressions(before);
}
