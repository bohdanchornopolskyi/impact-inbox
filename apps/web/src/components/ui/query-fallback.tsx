"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { EmptyState, ErrorState, Skeleton } from "@repo/ui/client";
import { getApiErrorMessage, isApiErrorCode } from "@/lib/api-error";

type QueryFallbackProps = {
  query: Pick<UseQueryResult, "error" | "isError" | "refetch">;
  errorTitle: string;
  /** Shown instead of the error when the record doesn't exist. */
  notFoundTitle?: string;
};

/** What to show while a query has no data: loading, an error to retry, or not found. */
export function QueryFallback({
  query,
  errorTitle,
  notFoundTitle,
}: QueryFallbackProps) {
  if (notFoundTitle && isApiErrorCode(query.error, "NOT_FOUND")) {
    return (
      <EmptyState
        title={notFoundTitle}
        description="It may have been deleted."
      />
    );
  }

  return query.isError ? (
    <ErrorState
      title={errorTitle}
      description={getApiErrorMessage(query.error)}
      onRetry={() => void query.refetch()}
    />
  ) : (
    <Skeleton />
  );
}
