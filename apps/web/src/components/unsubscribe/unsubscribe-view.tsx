"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TEST_UNSUBSCRIBE_TOKEN, type UnsubscribeInput } from "@repo/shared";
import { Button, FormError } from "@repo/ui/client";
import { previewUnsubscribe, unsubscribe } from "@/lib/api/unsubscribe-api";
import { isApiErrorCode } from "@/lib/api-error";

function Panel({
  title,
  focusTitle = false,
  children,
}: {
  title: string;
  focusTitle?: boolean;
  children?: ReactNode;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  // The pressed button disappears with the result, which would drop keyboard focus.
  useEffect(() => {
    if (focusTitle) titleRef.current?.focus();
  }, [focusTitle]);

  return (
    <>
      <h1
        ref={titleRef}
        tabIndex={-1}
        className="text-ui-2xl font-semibold text-text-primary outline-none"
      >
        {title}
      </h1>
      <div className="mt-4 space-y-4 text-ui-md text-text-secondary">
        {children}
      </div>
    </>
  );
}

function UnsubscribeContent({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["unsubscribe", token];
  // By default requests wait for a connection, which would hide the offline error.
  const preview = useQuery({
    queryKey,
    queryFn: () => previewUnsubscribe(token),
    networkMode: "always",
  });
  const optOut = useMutation({
    mutationFn: (choice: Omit<UnsubscribeInput, "token">) =>
      unsubscribe({ token, ...choice }),
    networkMode: "always",
    onSuccess: (data) => queryClient.setQueryData(queryKey, data),
  });

  if (
    isApiErrorCode(preview.error, "NOT_FOUND") ||
    isApiErrorCode(optOut.error, "NOT_FOUND")
  ) {
    return (
      <Panel title="This link doesn't work">
        <p>
          It may be incomplete. Open the unsubscribe link in the email again, or
          copy the whole address into your browser.
        </p>
      </Panel>
    );
  }

  if (!preview.data) {
    if (preview.isError) {
      return (
        <Panel title="We couldn't load this page">
          <p role="alert">
            Nothing has changed. Check your connection and try again.
          </p>
          <Button
            size="lg"
            fullWidth
            loading={preview.isFetching}
            onClick={() => void preview.refetch()}
          >
            Try again
          </Button>
        </Panel>
      );
    }

    return (
      <Panel title="Email preferences">
        <p role="status">Loading…</p>
      </Panel>
    );
  }

  const { emailMasked, listName, workspaceName } = preview.data;
  const email = <span className="text-text-primary">{emailMasked}</span>;
  const workspace = <strong>{workspaceName}</strong>;

  if (preview.data.globalUnsubscribed) {
    return (
      <Panel
        key="all"
        title="You're unsubscribed from all email"
        focusTitle={optOut.isSuccess}
      >
        <p>
          {email} won&apos;t get any more marketing email from {workspace}. You
          can close this page.
        </p>
      </Panel>
    );
  }

  const leftList = listName !== null && preview.data.listUnsubscribed;
  const pendingChoice = optOut.isPending ? optOut.variables : null;

  return (
    <Panel
      key={leftList ? "list" : "choose"}
      title={leftList ? "You're off this list" : "Unsubscribe"}
      focusTitle={leftList && optOut.isSuccess}
    >
      {leftList ? (
        <>
          <p>
            {email} is off the <strong>{listName}</strong> list from {workspace}.
          </p>
          <p>
            You may still get email from other {workspaceName} lists. You can
            stop those too.
          </p>
        </>
      ) : listName !== null ? (
        <p>
          {email} gets the <strong>{listName}</strong> list from {workspace}.
          Choose what to stop.
        </p>
      ) : (
        <p>
          Stop all marketing email from {workspace} to {email}.
        </p>
      )}
      {optOut.isError ? (
        <FormError message="We couldn't confirm that. Check your connection and try again." />
      ) : null}
      <div className="space-y-3">
        {listName !== null && !leftList ? (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            loading={Boolean(pendingChoice?.list)}
            disabled={optOut.isPending}
            onClick={() => optOut.mutate({ list: true })}
          >
            Leave this list
          </Button>
        ) : null}
        <Button
          variant={listName === null ? "primary" : "secondary"}
          size="lg"
          fullWidth
          loading={Boolean(pendingChoice?.global)}
          disabled={optOut.isPending}
          onClick={() => optOut.mutate({ global: true })}
        >
          Stop all email
        </Button>
      </div>
    </Panel>
  );
}

export function UnsubscribeView({ token }: { token: string }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md items-center px-4 py-8 sm:py-16">
      <div className="w-full rounded-2xl border border-border-default bg-surface-card p-6 wrap-anywhere shadow-sm sm:p-8">
        {token === TEST_UNSUBSCRIBE_TOKEN ? (
          <p className="mb-4 text-ui-sm text-text-secondary">
            This is a sample from a test email. Nothing you choose here is saved.
          </p>
        ) : null}
        <UnsubscribeContent token={token} />
      </div>
    </main>
  );
}
