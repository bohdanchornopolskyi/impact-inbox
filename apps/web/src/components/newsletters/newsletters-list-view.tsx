"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/client";
import { BackLink } from "@/components/app/back-link";
import { FeatureLock } from "@/components/app/feature-lock";
import { WorkspacePageShell } from "@/components/app/workspace-page-chrome";
import { NewsletterModal } from "@/components/newsletters/newsletter-modal";
import { useWorkspace } from "@/contexts/workspace-context";
import { getApiErrorMessage } from "@/lib/api-error";
import { useNewsletters } from "@/lib/newsletters/newsletter-hooks";
import { useWorkspaceAccess } from "@/lib/workspaces/use-workspace-access";

export function NewslettersListView() {
  const { workspace } = useWorkspace();
  const { locked, canEdit } = useWorkspaceAccess();
  const [createOpen, setCreateOpen] = useState(false);
  const newslettersQuery = useNewsletters();
  const newsletters = newslettersQuery.data;

  const newNewsletterButton = canEdit ? (
    <Button variant="primary" onClick={() => setCreateOpen(true)}>
      New newsletter
    </Button>
  ) : null;

  function renderResults() {
    if (!newsletters) {
      return newslettersQuery.isError ? (
        <ErrorState
          title="We couldn't load newsletters"
          description={getApiErrorMessage(newslettersQuery.error)}
          onRetry={() => void newslettersQuery.refetch()}
        />
      ) : (
        <Skeleton />
      );
    }

    if (newsletters.length === 0) {
      return (
        <EmptyState
          title="No newsletters yet"
          description="Save a template, list and sender once, then start each edition from them."
          action={newNewsletterButton}
        />
      );
    }

    return (
      <Table>
        <TableHeader>
          <TableRow interactive={false} className="h-10">
            <TableHead>Name</TableHead>
            <TableHead>Template</TableHead>
            <TableHead className="hidden sm:table-cell">List</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {newsletters.map((newsletter) => (
            <TableRow key={newsletter.id}>
              <TableCell>
                <Link
                  href={`/${workspace.slug}/campaigns/newsletters/${newsletter.id}`}
                  className="font-medium text-text hover:underline"
                >
                  {newsletter.name}
                </Link>
              </TableCell>
              <TableCell>{newsletter.templateName}</TableCell>
              <TableCell className="hidden sm:table-cell">
                {newsletter.listName ?? "No list"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  }

  return (
    <WorkspacePageShell className="flex flex-col gap-5">
      <BackLink path="/campaigns">All campaigns</BackLink>
      <PageHeader
        className="flex-wrap"
        title="Newsletters"
        description="Reuse the same settings for every edition you send."
        actions={newNewsletterButton}
      />

      <FeatureLock
        locked={locked}
        orgId={workspace.organizationId}
        title="Newsletters are locked"
        description="Subscribe to create and send newsletters. Templates remain available in template access mode."
      >
        <div aria-busy={newslettersQuery.isFetching}>{renderResults()}</div>
      </FeatureLock>

      {createOpen ? (
        <NewsletterModal newsletter={null} onClose={() => setCreateOpen(false)} />
      ) : null}
    </WorkspacePageShell>
  );
}
