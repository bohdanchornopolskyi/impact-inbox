"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Search,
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
import { contactFullName } from "@/components/contacts/contact-name-draft";
import { CONTACTS_LOCK_TEXT } from "@/components/contacts/contacts-lock-text";
import { CreateContactModal } from "@/components/contacts/modals/create-contact-modal";
import { PageControls } from "@/components/contacts/page-controls";
import { useWorkspace } from "@/contexts/workspace-context";
import { getApiErrorMessage } from "@/lib/api-error";
import { useContacts } from "@/lib/contacts/contact-hooks";
import { pageRange, usePageRows } from "@/lib/contacts/paging";
import { useWorkspaceAccess } from "@/lib/workspaces/use-workspace-access";

export function ContactsListView() {
  const { workspace } = useWorkspace();
  const { locked, canEdit } = useWorkspaceAccess();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const contactsQuery = useContacts({
    search: search.trim() || undefined,
    ...pageRange(page),
  });
  const { rows: contacts, hasNext } = usePageRows(contactsQuery, page, setPage);

  function changeSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  const addContactButton = canEdit ? (
    <Button variant="primary" onClick={() => setCreateOpen(true)}>
      Add contact
    </Button>
  ) : null;

  function renderResults() {
    if (!contacts) {
      return contactsQuery.isError ? (
        <ErrorState
          title="We couldn't load contacts"
          description={getApiErrorMessage(contactsQuery.error)}
          onRetry={() => void contactsQuery.refetch()}
        />
      ) : (
        <Skeleton />
      );
    }

    if (contacts.length === 0) {
      // An empty result of the previous search says nothing about this one.
      if (contactsQuery.isPlaceholderData) {
        return <Skeleton />;
      }
      return search.trim() ? (
        <EmptyState
          title="No contacts found"
          description="Try another name or email."
          action={
            <Button variant="secondary" onClick={() => changeSearch("")}>
              Clear search
            </Button>
          }
        />
      ) : (
        <EmptyState
          title="No contacts yet"
          description="Add people to this workspace to send campaigns."
          action={addContactButton}
        />
      );
    }

    return (
      <Table>
        <TableHeader>
          <TableRow interactive={false} className="h-10">
            <TableHead>Email</TableHead>
            <TableHead>Name</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {contacts.map((contact) => (
            <TableRow key={contact.id}>
              <TableCell className="wrap-anywhere">
                <Link
                  href={`/${workspace.slug}/contacts/${contact.id}`}
                  className="font-medium text-text hover:underline"
                >
                  {contact.email}
                </Link>
              </TableCell>
              <TableCell className="wrap-anywhere">
                {contactFullName(contact) || "No name"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  }

  return (
    <WorkspacePageShell>
      <PageHeader
        className="mb-5 flex-wrap"
        title="Contacts"
        description="Manage people in this workspace."
        actions={
          <div className="flex gap-2">
            <Link
              href={`/${workspace.slug}/contacts/lists`}
              className="inline-flex h-control-md items-center rounded-sm border border-border-strong bg-surface px-3.5 text-sm font-semibold text-text-2 hover:bg-bg"
            >
              Lists
            </Link>
            {addContactButton}
          </div>
        }
      />

      <FeatureLock
        locked={locked}
        orgId={workspace.organizationId}
        {...CONTACTS_LOCK_TEXT}
      >
        <div className="mb-4 w-full max-w-xs">
          <Search
            placeholder="Search contacts"
            aria-label="Search contacts"
            value={search}
            onChange={(event) => changeSearch(event.target.value)}
          />
        </div>

        <div aria-busy={contactsQuery.isFetching}>{renderResults()}</div>
        <PageControls
          page={page}
          hasNext={hasNext}
          disabled={contactsQuery.isPlaceholderData}
          onPageChange={setPage}
        />
      </FeatureLock>

      {createOpen ? (
        <CreateContactModal onClose={() => setCreateOpen(false)} />
      ) : null}
    </WorkspacePageShell>
  );
}
