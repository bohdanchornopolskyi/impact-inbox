"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ContactData } from "@repo/shared";
import { BasePopover, Input, Popover } from "@repo/ui/client";
import { useContacts } from "@/lib/contacts/contact-hooks";

type PreviewContactPickerProps = {
  contact: ContactData | null;
  onChange: (contact: ContactData | null) => void;
  placeholder?: string;
  emptyOption?: { label: string; hint: string };
};

function contactName(contact: ContactData): string {
  return [contact.firstName, contact.lastName].filter(Boolean).join(" ");
}

const optionClassName =
  "flex w-full min-w-0 flex-col rounded-xs px-2 py-1.5 text-left text-sm text-text hover:bg-surface-sunken focus-visible:bg-surface-sunken aria-pressed:bg-accent-soft";

function ContactOptions({
  contact,
  onChange,
  emptyOption = { label: "No contact", hint: "Show merge tags as written" },
}: PreviewContactPickerProps) {
  const [search, setSearch] = useState("");
  const contactsQuery = useContacts({ search: search.trim() || undefined });
  const contacts = contactsQuery.data ?? [];

  return (
    <div className="flex flex-col gap-1.5">
      <Input
        type="search"
        aria-label="Search contacts"
        placeholder="Search contacts"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
        <BasePopover.Close
          className={optionClassName}
          aria-pressed={contact === null}
          onClick={() => onChange(null)}
        >
          {emptyOption.label}
          <span className="text-xs text-text-3">{emptyOption.hint}</span>
        </BasePopover.Close>
        {contacts.map((option) => {
          const name = contactName(option);
          return (
            <BasePopover.Close
              key={option.id}
              className={optionClassName}
              aria-pressed={option.id === contact?.id}
              onClick={() => onChange(option)}
            >
              <span className="w-full truncate">{name || option.email}</span>
              {name ? (
                <span className="w-full truncate text-xs text-text-3">
                  {option.email}
                </span>
              ) : null}
            </BasePopover.Close>
          );
        })}
        {contacts.length === 0 ? (
          <p role="status" className="px-2 py-1.5 text-xs text-text-3">
            {contactsQuery.isLoading
              ? "Loading contacts..."
              : contactsQuery.isError
                ? "Couldn't load contacts"
                : search.trim()
                  ? "No contacts match"
                  : "No contacts yet"}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function PreviewContactPicker({
  contact,
  onChange,
  placeholder = "Preview as…",
  emptyOption,
}: PreviewContactPickerProps) {
  return (
    <Popover
      align="end"
      className="w-72"
      triggerClassName="h-control-md max-w-60 py-0"
      trigger={
        <>
          <span className="truncate">
            {contact ? contactName(contact) || contact.email : placeholder}
          </span>
          <ChevronDown className="size-3.75 shrink-0" strokeWidth={1.5} />
        </>
      }
    >
      <ContactOptions
        contact={contact}
        onChange={onChange}
        emptyOption={emptyOption}
      />
    </Popover>
  );
}
