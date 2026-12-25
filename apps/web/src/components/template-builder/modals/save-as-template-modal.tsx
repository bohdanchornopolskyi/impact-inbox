"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CreateTemplateInput } from "@repo/shared";
import { Input } from "@repo/ui/client";
import { FormModal } from "@/components/ui/form-modal";
import { useWorkspace } from "@/contexts/workspace-context";
import { useCreateTemplate } from "@/lib/templates/template-hooks";
import { useToastMutation } from "@/lib/use-toast-mutation";
import { useBuilderStore } from "../builder-provider";
import { TEMPLATE_NAME_MAX_LENGTH } from "../template-name";

type SaveAsTemplateModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function SaveAsTemplateModal({
  open,
  onOpenChange,
}: SaveAsTemplateModalProps) {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const store = useBuilderStore();
  const createTemplate = useCreateTemplate();
  const [name, setName] = useState("");
  const create = useToastMutation({
    mutationFn: (input: CreateTemplateInput) =>
      createTemplate.mutateAsync(input),
    errorMessage: "Could not save as a new template",
    successMessage: "Saved as a new template",
    onSuccess: (template) => {
      onOpenChange(false);
      router.push(`/${workspace.slug}/templates/${template.id}`);
    },
  });

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || create.isPending) {
      return;
    }
    create.mutate({ name: name.trim(), content: store.getState().content });
  }

  return (
    <FormModal
      open={open}
      onClose={() => onOpenChange(false)}
      title="Save as new template"
      description="Makes a new template from what's on the canvas and opens it."
      formId="save-as-template-form"
      submitLabel="Create template"
      isPending={create.isPending}
      submitDisabled={!name.trim()}
    >
      <form id="save-as-template-form" onSubmit={handleSubmit}>
        <Input
          label="Template name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={TEMPLATE_NAME_MAX_LENGTH}
          autoFocus
        />
      </form>
    </FormModal>
  );
}
