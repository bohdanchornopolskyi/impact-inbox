import type { UseQueryResult } from "@tanstack/react-query";
import { ErrorState, MetricTile, Skeleton } from "@repo/ui/client";
import type { EngagementStatsData } from "@repo/shared";
import {
  engagementMetrics,
  reportsNote,
} from "@/lib/analytics/engagement-metrics";
import { getApiErrorMessage } from "@/lib/api-error";

export function EngagementResults({
  query,
}: {
  query: UseQueryResult<EngagementStatsData>;
}) {
  const stats = query.data;

  if (!stats) {
    return query.isError ? (
      <ErrorState
        title="We couldn't load the results"
        description={getApiErrorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    ) : (
      <Skeleton />
    );
  }

  const note = reportsNote(stats);

  return (
    <section aria-labelledby="results-heading" className="flex flex-col gap-4">
      <h2 id="results-heading" className="text-base font-semibold text-text">
        Results
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {engagementMetrics(stats).map((metric) => (
          <li key={metric.label} className="grid">
            <MetricTile
              label={metric.label}
              value={metric.value}
              period={metric.note}
            />
          </li>
        ))}
      </ul>
      <div className="flex max-w-prose flex-col gap-1 text-xs text-text-3">
        <p>
          Each person counts once per campaign. Open counts are approximate
          because some mail apps block images and others load them before anyone
          reads the email. A click can be counted without an open.
        </p>
        {note ? <p>{note}</p> : null}
      </div>
    </section>
  );
}
