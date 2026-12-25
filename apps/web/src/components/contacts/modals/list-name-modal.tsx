"use client";

import { useRouter } from "next/navigation";
import { Input } from "@repo/ui/client";
import type { ContactListData } from "@repo/shared";
import { FormModal } from "@/components/ui/form-modal";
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
    <FormModal
      onClose={onClose}
      title={list ? "Rename list" : "New list"}
      formId={FORM_ID}
      submitLabel={list ? "Save" : "Create list"}
      isPending={create.isPending || update.isPending}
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
    </FormModal>
  );
}
