"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Input } from "@repo/ui/client";
import {
  createTemplateLayoutContent,
  type CreateTemplateInput,
} from "@repo/shared";
import {
  TemplateLayoutPicker,
  type TemplateLayoutChoice,
} from "@/components/template-builder/template-layout-picker";
import { FormModal } from "@/components/ui/form-modal";
import { useWorkspace } from "@/contexts/workspace-context";
import { useCreateTemplate } from "@/lib/templates/template-hooks";
import { useToastMutation } from "@/lib/use-toast-mutation";

type CreateTemplateModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function CreateTemplateModal({
  open,
  onOpenChange,
}: CreateTemplateModalProps) {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const createTemplate = useCreateTemplate();
  const create = useToastMutation({
    mutationFn: (input: CreateTemplateInput) =>
      createTemplate.mutateAsync(input),
    errorMessage: "Could not create template",
    onSuccess: (template) => {
      onOpenChange(false);
      router.push(`/${workspace.slug}/templates/${template.id}`);
    },
  });
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [layout, setLayout] = useState<TemplateLayoutChoice>("blank");

  useEffect(() => {
    if (!open) {
      setName("");
      setError("");
      setLayout("blank");
    }
  }, [open]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    if (!name.trim()) {
      setError("Enter a template name.");
      return;
    }

    create.mutate({
      name: name.trim(),
      ...(layout === "blank"
        ? {}
        : {
            content: createTemplateLayoutContent(layout, {
              workspaceName: workspace.name,
              physicalAddress: workspace.physicalAddress,
              brandKit: workspace.brandKit,
            }),
          }),
    });
  }

  return (
    <FormModal
      open={open}
      onClose={() => onOpenChange(false)}
      title="New template"
      description="Start from a layout or a blank canvas. You can change everything later."
      className="max-w-180"
      formId="create-template-form"
      submitLabel="Create template"
      isPending={create.isPending}
    >
      <form
        id="create-template-form"
        onSubmit={handleSubmit}
        className="flex flex-col gap-5"
      >
        <Input
          label="Template name"
          value={name}
          error={error}
          onChange={(event) => {
            setName(event.target.value);
            if (error) {
              setError("");
            }
          }}
          placeholder="Welcome email"
          autoFocus
        />
        <TemplateLayoutPicker value={layout} onChange={setLayout} />
      </form>
    </FormModal>
  );
}
