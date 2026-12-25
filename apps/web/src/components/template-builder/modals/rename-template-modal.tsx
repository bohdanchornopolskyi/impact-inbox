"use client";

import { useEffect, useState } from "react";
import type { TemplateData } from "@repo/shared";
import { Input } from "@repo/ui/client";
import { FormModal } from "@/components/ui/form-modal";
import { useUpdateTemplate } from "@/lib/templates/template-hooks";
import { useToastMutation } from "@/lib/use-toast-mutation";
import { nextTemplateName, TEMPLATE_NAME_MAX_LENGTH } from "../template-name";

type RenameTemplateModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templateId: string;
  currentName: string;
  expectedUpdatedAt: string;
  onRenamed?: (template: TemplateData) => void;
};

export function RenameTemplateModal({
  open,
  onOpenChange,
  templateId,
  currentName,
  expectedUpdatedAt,
  onRenamed,
}: RenameTemplateModalProps) {
  const updateTemplate = useUpdateTemplate(templateId);
  const rename = useToastMutation({
    mutationFn: (nextName: string) =>
      updateTemplate.mutateAsync({
        name: nextName,
        expectedUpdatedAt,
      }),
    successMessage: "Template renamed",
    errorMessage: "Could not rename template",
    onSuccess: (template) => {
      onRenamed?.(template);
      onOpenChange(false);
    },
  });
  const [name, setName] = useState(currentName);

  useEffect(() => {
    if (open) {
      setName(currentName);
    }
  }, [open, currentName]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    const next = nextTemplateName(name, currentName);
    if (!next) {
      onOpenChange(false);
      return;
    }

    rename.mutate(next);
  }

  return (
    <FormModal
      open={open}
      onClose={() => onOpenChange(false)}
      title="Rename template"
      formId="rename-template-form"
      submitLabel="Save"
      submitDisabled={!name.trim() || rename.isPending}
    >
      <form id="rename-template-form" onSubmit={handleSubmit} className="mt-4">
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
