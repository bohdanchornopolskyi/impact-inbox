"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Button, FormError } from "@repo/ui/client";
import { acceptListConfirm, previewListConfirm } from "@/lib/api/contacts-api";
import { isApiErrorCode } from "@/lib/api-error";

function ConfirmSubscriptionContent({ token }: { token: string }) {
  const previewQuery = useQuery({
    queryKey: ["list-confirm", token],
    queryFn: () => previewListConfirm(token),
    enabled: Boolean(token),
  });
  const accept = useMutation({ mutationFn: () => acceptListConfirm(token) });
  const preview = previewQuery.data;

  if (!token || isApiErrorCode(previewQuery.error, "NOT_FOUND")) {
    return <p>This link doesn&apos;t work. Open it from the email again.</p>;
  }

  if (!preview) {
    return previewQuery.isError ? (
      <div className="flex flex-col items-start gap-4">
        <p role="alert">
          We couldn&apos;t load this page. Check your connection and try again.
        </p>
        <Button
          loading={previewQuery.isFetching}
          onClick={() => void previewQuery.refetch()}
        >
          Try again
        </Button>
      </div>
    ) : (
      <p role="status">Loading…</p>
    );
  }

  if (accept.isSuccess) {
    return (
      <p role="status" className="text-text">
        You are subscribed to {preview.listName}. You can close this page.
      </p>
    );
  }

  if (preview.alreadyUsed) {
    return <p>This confirmation link was already used.</p>;
  }

  if (preview.expired) {
    return <p>This confirmation link has expired.</p>;
  }

  return (
    <div className="flex flex-col items-start gap-4">
      <p>
        Confirm subscription to <strong>{preview.listName}</strong> from{" "}
        {preview.workspaceName} for {preview.emailMasked}.
      </p>
      {accept.isError ? (
        <FormError message="We couldn't confirm that. Try again." />
      ) : null}
      <Button
        variant="primary"
        loading={accept.isPending}
        onClick={() => accept.mutate()}
      >
        Confirm subscription
      </Button>
    </div>
  );
}

function ConfirmSubscriptionFromUrl() {
  const token = useSearchParams().get("token") ?? "";
  return <ConfirmSubscriptionContent token={token} />;
}

export function ConfirmSubscriptionView() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md items-center px-4 py-16">
      <div className="w-full rounded-lg border border-border bg-surface p-6 wrap-anywhere shadow-sm sm:p-8">
        <h1 className="text-2xl font-semibold text-text">
          Confirm subscription
        </h1>
        <div className="mt-4 text-md text-text-2">
          <Suspense fallback={<p role="status">Loading…</p>}>
            <ConfirmSubscriptionFromUrl />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
