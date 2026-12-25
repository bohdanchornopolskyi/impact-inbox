"use client";

import { useRestoreRevision } from "../builder-provider";
import { ConfirmModal } from "@/components/ui/confirm-modal";

type RestoreRevisionModalProps = {
  revisionId: string;
  onClose: () => void;
};

export function RestoreRevisionModal({
  revisionId,
  onClose,
}: RestoreRevisionModalProps) {
  const { restore, isPending } = useRestoreRevision();

  async function handleRestore() {
    const restored = await restore(revisionId);
    if (restored) {
      onClose();
    }
  }

  return (
    <ConfirmModal
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title="Restore version"
      description="The current working copy is saved as a new version before this one is applied."
      confirmLabel="Restore version"
      variant="primary"
      isPending={isPending}
      onConfirm={() => void handleRestore()}
    >
      <p className="text-sm text-text-2">
        Nothing is removed from version history.
      </p>
    </ConfirmModal>
  );
}
