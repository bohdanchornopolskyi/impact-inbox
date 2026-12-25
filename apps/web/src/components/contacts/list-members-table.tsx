"use client";

import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  DropdownMenu,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type DropdownMenuItem,
} from "@repo/ui/client";
import type { ListMemberData } from "@repo/shared";
import { ContactStatusBadge } from "@/components/contacts/contact-status-badge";
import { ConfirmModal } from "@/components/template-builder/modals/confirm-modal";
import { useWorkspace } from "@/contexts/workspace-context";
import {
  useRemoveListMember,
  useResendListConfirm,
  useUnsubscribeListMember,
} from "@/lib/contacts/contact-hooks";

type ListMembersTableProps = {
  listId: string;
  members: ListMemberData[];
  canEdit: boolean;
};

export function ListMembersTable({
  listId,
  members,
  canEdit,
}: ListMembersTableProps) {
  const { workspace } = useWorkspace();
  const resend = useResendListConfirm(listId);
  const unsubscribe = useUnsubscribeListMember(listId);
  const remove = useRemoveListMember(listId);
  const [unsubscribing, setUnsubscribing] = useState<ListMemberData | null>(
    null,
  );
  const [removing, setRemoving] = useState<ListMemberData | null>(null);

  function memberActions(member: ListMemberData): DropdownMenuItem[] {
    const canBeEmailed = !member.suppressedAt && !member.globalUnsubscribedAt;
    return [
      ...(member.status === "pending" && canBeEmailed
        ? [
            {
              label: "Resend confirmation email",
              disabled: resend.isPending,
              onSelect: () => resend.mutate(member.contactId),
            },
          ]
        : []),
      ...(member.status !== "unsubscribed"
        ? [
            {
              label: "Unsubscribe from list",
              onSelect: () => setUnsubscribing(member),
            },
          ]
        : []),
      {
        label: "Remove from list",
        destructive: true,
        onSelect: () => setRemoving(member),
      },
    ];
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow interactive={false} className="h-10">
            <TableHead>Email</TableHead>
            <TableHead>Status</TableHead>
            {canEdit ? (
              <TableHead className="w-12 pl-0">
                <span className="sr-only">Actions</span>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((member) => (
            <TableRow key={member.id}>
              <TableCell className="wrap-anywhere">
                <Link
                  href={`/${workspace.slug}/contacts/${member.contactId}`}
                  className="font-medium text-text hover:underline"
                >
                  {member.email}
                </Link>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <ContactStatusBadge
                  status={member.status}
                  suppressed={Boolean(member.suppressedAt)}
                  globallyUnsubscribed={Boolean(member.globalUnsubscribedAt)}
                />
              </TableCell>
              {canEdit ? (
                <TableCell className="pl-0">
                  <DropdownMenu
                    aria-label={`Actions for ${member.email}`}
                    trigger={<Ellipsis className="size-4" aria-hidden />}
                    items={memberActions(member)}
                  />
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {unsubscribing ? (
        <ConfirmModal
          open
          onOpenChange={() => setUnsubscribing(null)}
          title="Unsubscribe this contact?"
          description={`${unsubscribing.email} stays on this list but no longer gets its campaigns. To undo this, remove them from the list and add them again.`}
          confirmLabel="Unsubscribe"
          isPending={unsubscribe.isPending}
          onConfirm={() =>
            unsubscribe.mutate(unsubscribing.contactId, {
              onSuccess: () => setUnsubscribing(null),
            })
          }
        />
      ) : null}
      {removing ? (
        <ConfirmModal
          open
          onOpenChange={() => setRemoving(null)}
          title="Remove from this list?"
          description={`${removing.email} stays in your contacts. If they opted out through an email, they come back as unsubscribed when you add them again.`}
          confirmLabel="Remove from list"
          variant="danger"
          isPending={remove.isPending}
          onConfirm={() =>
            remove.mutate(removing.contactId, {
              onSuccess: () => setRemoving(null),
            })
          }
        />
      ) : null}
    </>
  );
}
