"use client";

import { useUpdateTemplate } from "@/lib/templates/template-hooks";
import { useToastMutation } from "@/lib/use-toast-mutation";
import { ConfirmModal } from "@/components/ui/confirm-modal";

type RestoreTemplateModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templateId: string;
  templateName: string;
  expectedUpdatedAt: string;
  onRestored?: () => void;
};

export function RestoreTemplateModal({
  open,
  onOpenChange,
  templateId,
  templateName,
  expectedUpdatedAt,
  onRestored,
}: RestoreTemplateModalProps) {
  const updateTemplate = useUpdateTemplate(templateId);
  const { mutateAsync, isPending } = useToastMutation({
    mutationFn: () =>
      updateTemplate.mutateAsync({ archived: false, expectedUpdatedAt }),
    successMessage: "Template restored",
    errorMessage: "Could not restore template",
    onSuccess: () => {
      onOpenChange(false);
      onRestored?.();
    },
  });

  return (
    <ConfirmModal
      open={open}
      onOpenChange={onOpenChange}
      title="Restore template"
      description={`Restore "${templateName}" to the active list?`}
      confirmLabel="Restore template"
      variant="primary"
      isPending={isPending}
      onConfirm={() => void mutateAsync()}
    >
      <p className="text-sm text-text-2">
        Working copy and version history are unchanged.
      </p>
    </ConfirmModal>
  );
}
