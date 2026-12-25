"use client";

import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  DropdownMenu,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from "@repo/ui/client";
import type { ContactDetailData } from "@repo/shared";
import { FeatureLock } from "@/components/app/feature-lock";
import { WorkspacePageShell } from "@/components/app/workspace-page-chrome";
import {
  contactFullName,
  contactNameUpdate,
  resolveContactNameFields,
  type ContactNameFields,
} from "@/components/contacts/contact-name-draft";
import { ContactStatusBadge } from "@/components/contacts/contact-status-badge";
import { CONTACTS_LOCK_TEXT } from "@/components/contacts/contacts-lock-text";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { useWorkspace } from "@/contexts/workspace-context";
import { getApiErrorMessage, isApiErrorCode } from "@/lib/api-error";
import {
  useContact,
  useDeleteContact,
  useUpdateContact,
} from "@/lib/contacts/contact-hooks";
import { useWorkspaceAccess } from "@/lib/workspaces/use-workspace-access";
import { showToast } from "@/stores/toast-store";

export function ContactDetailView({ contactId }: { contactId: string }) {
  const { workspace } = useWorkspace();
  const contactQuery = useContact(contactId);
  const contact = contactQuery.data;

  return (
    <WorkspacePageShell className="flex flex-col gap-5">
      <Link
        href={`/${workspace.slug}/contacts`}
        className="w-fit text-sm text-text-2 hover:underline"
      >
        ← All contacts
      </Link>
      {isApiErrorCode(contactQuery.error, "NOT_FOUND") ? (
        <EmptyState
          title="Contact not found"
          description="It may have been deleted."
        />
      ) : contact ? (
        <ContactContent key={contact.id} contact={contact} />
      ) : contactQuery.isError ? (
        <ErrorState
          title="We couldn't load this contact"
          description={getApiErrorMessage(contactQuery.error)}
          onRetry={() => void contactQuery.refetch()}
        />
      ) : (
        <Skeleton />
      )}
    </WorkspacePageShell>
  );
}

function ContactContent({ contact }: { contact: ContactDetailData }) {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const { locked, canEdit } = useWorkspaceAccess();
  const remove = useDeleteContact();
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <PageHeader
        className="flex-wrap wrap-anywhere"
        title={contact.email}
        description={
          <div className="flex flex-wrap items-center gap-2">
            {contactFullName(contact)}
            {contact.suppressedAt ? <ContactStatusBadge suppressed /> : null}
            {contact.globalUnsubscribedAt ? (
              <ContactStatusBadge globallyUnsubscribed />
            ) : null}
          </div>
        }
        actions={
          canEdit ? (
            <DropdownMenu
              aria-label="More actions"
              trigger={<Ellipsis className="size-4" aria-hidden />}
              items={[
                {
                  label: "Delete contact",
                  destructive: true,
                  onSelect: () => setDeleteOpen(true),
                },
              ]}
            />
          ) : null
        }
      />

      <FeatureLock
        locked={locked}
        orgId={workspace.organizationId}
        {...CONTACTS_LOCK_TEXT}
      >
        <div className="flex flex-col gap-5">
          {canEdit ? <ContactIdentityEditor contact={contact} /> : null}

          <Card>
            <CardHeader>
              <CardTitle>Lists</CardTitle>
            </CardHeader>
            <CardBody>
              {contact.listMemberships.length === 0 ? (
                <p className="text-sm text-text-2">Not on any lists.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {contact.listMemberships.map((membership) => (
                    <li
                      key={membership.listId}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <Link
                        href={`/${workspace.slug}/contacts/lists/${membership.listId}`}
                        className="min-w-0 font-medium wrap-anywhere text-text hover:underline"
                      >
                        {membership.listName}
                      </Link>
                      <span className="shrink-0">
                        <ContactStatusBadge status={membership.status} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </FeatureLock>

      <ConfirmModal
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this contact?"
        description={`${contact.email} will be deleted and removed from every list. This cannot be undone. If they opted out through an email, had a hard bounce or complained, that is remembered when you add them again. An unsubscribe set by your team is not.`}
        confirmLabel="Delete contact"
        variant="danger"
        isPending={remove.isPending}
        onConfirm={() =>
          remove.mutate(contact.id, {
            onSuccess: () => router.push(`/${workspace.slug}/contacts`),
          })
        }
      />
    </>
  );
}

function ContactIdentityEditor({ contact }: { contact: ContactDetailData }) {
  const [nameDraft, setNameDraft] = useState<ContactNameFields | null>(null);
  const [unsubscribeOpen, setUnsubscribeOpen] = useState(false);
  const fields = resolveContactNameFields(contact, nameDraft);
  const saveName = useUpdateContact(contact.id, {
    successMessage: "Contact saved",
    errorMessage: "Could not save contact",
  });
  const toggleUnsubscribe = useUpdateContact(contact.id, {
    errorMessage: "Could not update unsubscribe status",
  });
  const clearSuppression = useUpdateContact(contact.id, {
    successMessage: "Suppression cleared",
    errorMessage: "Could not clear suppression",
  });
  const isUnsubscribed = contact.globalUnsubscribedAt !== null;
  const isUpdating =
    saveName.isPending ||
    toggleUnsubscribe.isPending ||
    clearSuppression.isPending;

  function editName(patch: Partial<ContactNameFields>) {
    setNameDraft({ ...fields, ...patch });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Details</CardTitle>
      </CardHeader>
      <CardBody>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            saveName.mutate(contactNameUpdate(fields), {
              onSuccess: () => setNameDraft(null),
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="First name"
              maxLength={255}
              value={fields.firstName}
              disabled={saveName.isPending}
              onChange={(event) => editName({ firstName: event.target.value })}
            />
            <Input
              label="Last name"
              maxLength={255}
              value={fields.lastName}
              disabled={saveName.isPending}
              onChange={(event) => editName({ lastName: event.target.value })}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant="primary"
              loading={saveName.isPending}
              disabled={isUpdating}
            >
              Save
            </Button>
            <Button
              variant="secondary"
              disabled={isUpdating}
              onClick={() => setUnsubscribeOpen(true)}
            >
              {isUnsubscribed
                ? "Clear global unsubscribe"
                : "Unsubscribe from all"}
            </Button>
            {contact.suppressedAt ? (
              <Button
                variant="secondary"
                disabled={isUpdating}
                onClick={() => clearSuppression.mutate({ suppressed: false })}
              >
                Clear suppression
              </Button>
            ) : null}
          </div>
        </form>
      </CardBody>

      <ConfirmModal
        open={unsubscribeOpen}
        onOpenChange={setUnsubscribeOpen}
        title={
          isUnsubscribed
            ? "Clear the global unsubscribe?"
            : "Unsubscribe from all lists?"
        }
        description={
          isUnsubscribed
            ? `${contact.email} may have opted out themselves. Clear this only if they asked to get your email again.`
            : `${contact.email} gets no more campaigns from this workspace.`
        }
        confirmLabel={isUnsubscribed ? "Clear unsubscribe" : "Unsubscribe"}
        isPending={toggleUnsubscribe.isPending}
        onConfirm={() =>
          toggleUnsubscribe.mutate(
            { globalUnsubscribed: !isUnsubscribed },
            {
              onSuccess: () => {
                setUnsubscribeOpen(false);
                showToast(
                  isUnsubscribed
                    ? "Global unsubscribe cleared"
                    : "Contact unsubscribed from all lists",
                );
              },
            },
          )
        }
      />
    </Card>
  );
}
