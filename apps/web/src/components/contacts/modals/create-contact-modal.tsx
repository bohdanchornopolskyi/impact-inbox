"use client";

import { Button, Input, Modal } from "@repo/ui/client";
import { useCreateContact } from "@/lib/contacts/contact-hooks";

const FORM_ID = "create-contact-form";

export function CreateContactModal({ onClose }: { onClose: () => void }) {
  const create = useCreateContact();

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title="Add contact"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            variant="primary"
            loading={create.isPending}
          >
            Add contact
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
    </Modal>
  );
}
