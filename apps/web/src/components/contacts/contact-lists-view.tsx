"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Button,
  EmptyState,
  PageHeader,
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
import { CONTACTS_LOCK_TEXT } from "@/components/contacts/contacts-lock-text";
import { ListNameModal } from "@/components/contacts/modals/list-name-modal";
import { QueryFallback } from "@/components/ui/query-fallback";
import { useWorkspace } from "@/contexts/workspace-context";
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
      return (
        <QueryFallback
          query={listsQuery}
          errorTitle="We couldn't load lists"
        />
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
      <BackLink path="/contacts">All contacts</BackLink>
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
