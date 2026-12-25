"use client";

import { useRouter } from "next/navigation";
import { Button, Input, Modal } from "@repo/ui/client";
import type { ContactListData } from "@repo/shared";
import { useWorkspace } from "@/contexts/workspace-context";
import {
  useCreateContactList,
  useUpdateContactList,
} from "@/lib/contacts/contact-hooks";

const FORM_ID = "list-name-form";

type ListNameModalProps = {
  /** Null creates a new list and opens it. */
  list: ContactListData | null;
  onClose: () => void;
};

export function ListNameModal({ list, onClose }: ListNameModalProps) {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const create = useCreateContactList();
  const update = useUpdateContactList(list?.id ?? "");

  function save(name: string) {
    if (list) {
      update.mutate({ name }, { onSuccess: onClose });
    } else {
      create.mutate(
        { name },
        {
          onSuccess: ({ id }) =>
            router.push(`/${workspace.slug}/contacts/lists/${id}`),
        },
      );
    }
  }

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title={list ? "Rename list" : "New list"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            variant="primary"
            loading={create.isPending || update.isPending}
          >
            {list ? "Save" : "Create list"}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        onSubmit={(event) => {
          event.preventDefault();
          save(String(new FormData(event.currentTarget).get("name")));
        }}
      >
        <Input
          name="name"
          label="List name"
          defaultValue={list?.name}
          maxLength={255}
          required
          autoFocus
        />
      </form>
    </Modal>
  );
}
