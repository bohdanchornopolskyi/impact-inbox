"use client";

import { useState } from "react";
import { Button, Input, Modal } from "@repo/ui/client";
import type { ListMemberData } from "@repo/shared";
import { contactFullName } from "@/components/contacts/contact-name-draft";
import { useAddListMember, useContacts } from "@/lib/contacts/contact-hooks";
import { showToast } from "@/stores/toast-store";

const FORM_ID = "add-member-form";
const SUGGESTIONS_ID = "add-member-suggestions";
const SUGGESTION_LIMIT = 10;

const ADDED_MESSAGES: Record<ListMemberData["status"], string> = {
  subscribed: "Contact added to this list",
  pending: "Contact added. They stay pending until they confirm by email.",
  unsubscribed: "Contact added, but they stay unsubscribed.",
};

type AddMemberModalProps = {
  listId: string;
  onClose: () => void;
};

export function AddMemberModal({ listId, onClose }: AddMemberModalProps) {
  const add = useAddListMember(listId);
  const [email, setEmail] = useState("");
  const search = email.trim();
  const { data: contacts = [] } = useContacts({
    search: search || undefined,
    limit: SUGGESTION_LIMIT,
  });
  const existing = contacts.find(
    (contact) => contact.email === search.toLowerCase(),
  );

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title="Add contact to list"
      description="Pick someone from your contacts or enter a new email."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            variant="primary"
            loading={add.isPending}
          >
            Add to list
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          add.mutate(
            existing
              ? { contactId: existing.id }
              : {
                  email: search,
                  firstName: String(form.get("firstName")).trim() || undefined,
                  lastName: String(form.get("lastName")).trim() || undefined,
                },
            {
              onSuccess: ({ status }) => {
                showToast(ADDED_MESSAGES[status]);
                onClose();
              },
            },
          );
        }}
      >
        <Input
          type="email"
          label="Email"
          list={SUGGESTIONS_ID}
          autoComplete="off"
          required
          autoFocus
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <datalist id={SUGGESTIONS_ID}>
          {contacts.map((contact) => (
            <option key={contact.id} value={contact.email}>
              {contactFullName(contact)}
            </option>
          ))}
        </datalist>
        {existing ? (
          <p role="status" className="text-sm text-text-2">
            {contactFullName(existing) || "This person"} is already in your
            contacts.
          </p>
        ) : (
          <>
            <Input
              name="firstName"
              label="First name (optional)"
              autoComplete="off"
              maxLength={255}
            />
            <Input
              name="lastName"
              label="Last name (optional)"
              autoComplete="off"
              maxLength={255}
            />
          </>
        )}
      </form>
    </Modal>
  );
}
