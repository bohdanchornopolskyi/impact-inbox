import type { EngagementStatsData } from "@repo/shared";

export type EngagementMetric = { label: string; value: string; note: string };

function formatCount(count: number): string {
  return count.toLocaleString("en-US");
}

/** Never rounds to 0% or 100% unless the count is exactly that. */
export function formatRate(count: number, base: number): string | null {
  if (base <= 0) {
    return null;
  }
  const percent = (count / base) * 100;
  if (percent > 0 && percent < 0.1) {
    return "<0.1%";
  }
  if (percent > 99.9 && percent < 100) {
    return ">99.9%";
  }
  return `${Number(percent.toFixed(1))}%`;
}

export function engagementMetrics(
  stats: EngagementStatsData,
): EngagementMetric[] {
  const { recipients, sent, reportedSends } = stats;

  function metric(
    label: string,
    count: number | null,
    base: number,
    baseLabel: string,
  ): EngagementMetric {
    if (count === null) {
      return { label, value: "—", note: "Not reported" };
    }
    const rate = formatRate(count, base);
    return {
      label,
      value: formatCount(count),
      note: rate ? `${rate} of ${baseLabel}` : `No ${baseLabel}`,
    };
  }

  const recipientsLabel = recipients
    ? `${formatCount(recipients)} ${recipients === 1 ? "recipient" : "recipients"}`
    : "recipients";
  const reportedLabel =
    reportedSends === sent
      ? "sent emails"
      : `${formatCount(reportedSends)} sent with reports`;

  return [
    metric("Sent", sent, recipients, recipientsLabel),
    metric("Failed", stats.failed, recipients, recipientsLabel),
    metric("Delivered", stats.delivered, reportedSends, reportedLabel),
    metric("Opens (approximate)", stats.uniqueOpens, sent, "sent emails"),
    metric("Clicks", stats.uniqueClicks, sent, "sent emails"),
    metric("Bounces", stats.bounces, reportedSends, reportedLabel),
    metric("Complaints", stats.complaints, reportedSends, reportedLabel),
    metric("Unsubscribes", stats.unsubscribes, sent, "sent emails"),
  ];
}

/** Explains missing or partial provider reports, or returns `null` when all sends have them. */
export function reportsNote({
  sent,
  reportedSends,
  delivered,
}: EngagementStatsData): string | null {
  if (sent === 0) {
    return null;
  }
  if (reportedSends === 0) {
    return "Delivered, bounces and complaints come from your send provider, and it hasn't reported any yet. SMTP servers never do.";
  }
  if (reportedSends < sent) {
    return `Delivered, bounces and complaints cover only the ${formatCount(reportedSends)} of ${formatCount(sent)} sent emails from campaigns with provider reports.`;
  }
  return delivered === null
    ? "Your send provider hasn't reported any deliveries yet."
    : null;
}
