"use client";

import { Input } from "@repo/ui/client";
import { FormModal } from "@/components/ui/form-modal";
import { useCreateContact } from "@/lib/contacts/contact-hooks";

const FORM_ID = "create-contact-form";

export function CreateContactModal({ onClose }: { onClose: () => void }) {
  const create = useCreateContact();

  return (
    <FormModal
      onClose={onClose}
      title="Add contact"
      formId={FORM_ID}
      submitLabel="Add contact"
      isPending={create.isPending}
    >
      <form
        id={FORM_ID}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          create.mutate(
            {
              email: String(form.get("email")),
              firstName: String(form.get("firstName")).trim() || undefined,
              lastName: String(form.get("lastName")).trim() || undefined,
            },
            { onSuccess: onClose },
          );
        }}
      >
        <Input
          name="email"
          type="email"
          label="Email"
          autoComplete="off"
          required
          autoFocus
        />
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
      </form>
    </FormModal>
  );
}
