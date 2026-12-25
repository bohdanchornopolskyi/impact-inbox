"use client";

import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Button,
  DropdownMenu,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from "@repo/ui/client";
import type { ContactListData } from "@repo/shared";
import { FeatureLock } from "@/components/app/feature-lock";
import { WorkspacePageShell } from "@/components/app/workspace-page-chrome";
import { CONTACTS_LOCK_TEXT } from "@/components/contacts/contacts-lock-text";
import { ImportWizardModal } from "@/components/contacts/import/import-wizard-modal";
import { ListMembersTable } from "@/components/contacts/list-members-table";
import { AddMemberModal } from "@/components/contacts/modals/add-member-modal";
import { ListNameModal } from "@/components/contacts/modals/list-name-modal";
import { PageControls } from "@/components/contacts/page-controls";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { useWorkspace } from "@/contexts/workspace-context";
import { getApiErrorMessage, isApiErrorCode } from "@/lib/api-error";
import {
  useContactList,
  useDeleteContactList,
  useListMembers,
  useUpdateContactList,
} from "@/lib/contacts/contact-hooks";
import { pageRange, usePageRows } from "@/lib/contacts/paging";
import { formatCount } from "@/lib/format-count";
import { useWorkspaceAccess } from "@/lib/workspaces/use-workspace-access";

export function ContactListDetailView({ listId }: { listId: string }) {
  const { workspace } = useWorkspace();
  const listQuery = useContactList(listId);
  const list = listQuery.data;

  return (
    <WorkspacePageShell className="flex flex-col gap-5">
      <Link
        href={`/${workspace.slug}/contacts/lists`}
        className="w-fit text-sm text-text-2 hover:underline"
      >
        ← All lists
      </Link>
      {isApiErrorCode(listQuery.error, "NOT_FOUND") ? (
        <EmptyState
          title="List not found"
          description="It may have been deleted."
        />
      ) : list ? (
        <ListContent key={list.id} list={list} />
      ) : listQuery.isError ? (
        <ErrorState
          title="We couldn't load this list"
          description={getApiErrorMessage(listQuery.error)}
          onRetry={() => void listQuery.refetch()}
        />
      ) : (
        <Skeleton />
      )}
    </WorkspacePageShell>
  );
}

function ListContent({ list }: { list: ContactListData }) {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const { locked, canEdit } = useWorkspaceAccess();
  const [page, setPage] = useState(1);
  const membersQuery = useListMembers(list.id, pageRange(page));
  const { rows: members, hasNext } = usePageRows(membersQuery, page, setPage);
  const updateList = useUpdateContactList(list.id);
  const remove = useDeleteContactList();
  const [openModal, setOpenModal] = useState<
    "add" | "import" | "rename" | "delete" | null
  >(null);
  const closeModal = () => setOpenModal(null);

  function renderMembers() {
    if (!members) {
      return membersQuery.isError ? (
        <ErrorState
          title="We couldn't load members"
          description={getApiErrorMessage(membersQuery.error)}
          onRetry={() => void membersQuery.refetch()}
        />
      ) : (
        <Skeleton />
      );
    }

    if (members.length === 0) {
      return (
        <EmptyState
          title="No members yet"
          description="Add contacts one by one or import a CSV file."
        />
      );
    }

    return (
      <ListMembersTable listId={list.id} members={members} canEdit={canEdit} />
    );
  }

  return (
    <>
      <PageHeader
        className="flex-wrap wrap-anywhere"
        title={list.name}
        description={`${formatCount(list.memberCount)} ${
          list.memberCount === 1 ? "member" : "members"
        }${list.doubleOptInEnabled ? " · double opt-in" : ""}`}
        actions={
          canEdit ? (
            <div className="flex items-center gap-2">
              <DropdownMenu
                aria-label="More actions"
                trigger={<Ellipsis className="size-4" aria-hidden />}
                items={[
                  {
                    label: "Rename list",
                    onSelect: () => setOpenModal("rename"),
                  },
                  {
                    label: list.doubleOptInEnabled
                      ? "Turn off double opt-in"
                      : "Turn on double opt-in",
                    disabled: updateList.isPending,
                    onSelect: () =>
                      updateList.mutate({
                        doubleOptInEnabled: !list.doubleOptInEnabled,
                      }),
                  },
                  {
                    label: "Delete list",
                    destructive: true,
                    separatorBefore: true,
                    onSelect: () => setOpenModal("delete"),
                  },
                ]}
              />
              <Button
                variant="secondary"
                onClick={() => setOpenModal("import")}
              >
                Import CSV
              </Button>
              <Button variant="primary" onClick={() => setOpenModal("add")}>
                Add contact
              </Button>
            </div>
          ) : null
        }
      />

      <FeatureLock
        locked={locked}
        orgId={workspace.organizationId}
        {...CONTACTS_LOCK_TEXT}
      >
        <div>
          <div aria-busy={membersQuery.isFetching}>{renderMembers()}</div>
          <PageControls
            page={page}
            hasNext={hasNext}
            disabled={membersQuery.isPlaceholderData}
            onPageChange={setPage}
          />
        </div>
      </FeatureLock>

      {openModal === "add" ? (
        <AddMemberModal listId={list.id} onClose={closeModal} />
      ) : null}
      {openModal === "import" ? (
        <ImportWizardModal listId={list.id} onClose={closeModal} />
      ) : null}
      {openModal === "rename" ? (
        <ListNameModal list={list} onClose={closeModal} />
      ) : null}
      <ConfirmModal
        open={openModal === "delete"}
        onOpenChange={closeModal}
        title="Delete this list?"
        description={`"${list.name}" will be deleted. This cannot be undone. Its members stay in your contacts. A scheduled or sending campaign that uses this list can't go out, and newsletters that use it are left with no list.`}
        confirmLabel="Delete list"
        variant="danger"
        isPending={remove.isPending}
        onConfirm={() =>
          remove.mutate(list.id, {
            onSuccess: () => router.push(`/${workspace.slug}/contacts/lists`),
          })
        }
      />
    </>
  );
}
