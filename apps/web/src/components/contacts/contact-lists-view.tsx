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
import { FeatureLock } from "@/components/app/feature-lock";
import { WorkspacePageShell } from "@/components/app/workspace-page-chrome";
import { CONTACTS_LOCK_TEXT } from "@/components/contacts/contacts-lock-text";
import { ListNameModal } from "@/components/contacts/modals/list-name-modal";
import { useWorkspace } from "@/contexts/workspace-context";
import { getApiErrorMessage } from "@/lib/api-error";
import { useContactLists } from "@/lib/contacts/contact-hooks";
import { formatCount } from "@/lib/format-count";
import { useWorkspaceAccess } from "@/lib/workspaces/use-workspace-access";

export function ContactListsView() {
  const { workspace } = useWorkspace();
  const { locked, canEdit } = useWorkspaceAccess();
  const listsQuery = useContactLists();
  const lists = listsQuery.data;
  const [createOpen, setCreateOpen] = useState(false);

  const newListButton = canEdit ? (
    <Button variant="primary" onClick={() => setCreateOpen(true)}>
      New list
    </Button>
  ) : null;

  function renderResults() {
    if (!lists) {
      return listsQuery.isError ? (
        <ErrorState
          title="We couldn't load lists"
          description={getApiErrorMessage(listsQuery.error)}
          onRetry={() => void listsQuery.refetch()}
        />
      ) : (
        <Skeleton />
      );
    }

    if (lists.length === 0) {
      return (
        <EmptyState
          title="No lists yet"
          description="A campaign goes to one list. Create a list, then add contacts to it."
          action={newListButton}
        />
      );
    }

    return (
      <Table>
        <TableHeader>
          <TableRow interactive={false} className="h-10">
            <TableHead>Name</TableHead>
            <TableHead>Members</TableHead>
            <TableHead className="hidden sm:table-cell">
              Double opt-in
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lists.map((list) => (
            <TableRow key={list.id}>
              <TableCell className="wrap-anywhere">
                <Link
                  href={`/${workspace.slug}/contacts/lists/${list.id}`}
                  className="font-medium text-text hover:underline"
                >
                  {list.name}
                </Link>
              </TableCell>
              <TableCell>{formatCount(list.memberCount)}</TableCell>
              <TableCell className="hidden sm:table-cell">
                {list.doubleOptInEnabled ? "On" : "Off"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  }

  return (
    <WorkspacePageShell className="flex flex-col gap-5">
      <Link
        href={`/${workspace.slug}/contacts`}
        className="w-fit text-sm text-text-2 hover:underline"
      >
        ← All contacts
      </Link>
      <PageHeader
        className="flex-wrap"
        title="Lists"
        description="Group contacts for campaigns and imports."
        actions={newListButton}
      />

      <FeatureLock
        locked={locked}
        orgId={workspace.organizationId}
        {...CONTACTS_LOCK_TEXT}
      >
        <div aria-busy={listsQuery.isFetching}>{renderResults()}</div>
      </FeatureLock>

      {createOpen ? (
        <ListNameModal list={null} onClose={() => setCreateOpen(false)} />
      ) : null}
    </WorkspacePageShell>
  );
}
