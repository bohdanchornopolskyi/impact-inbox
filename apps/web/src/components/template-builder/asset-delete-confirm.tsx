"use client";

import type {
  OrganizationAssetData,
  OrganizationAssetUsageData,
} from "@repo/shared";
import { ConfirmModal } from "@/components/ui/confirm-modal";

function formatAssetUsageMessage(usage: OrganizationAssetUsageData): string {
  const parts: string[] = [];
  if (usage.templateNames.length > 0) {
    parts.push(
      `templates (${usage.templateNames.slice(0, 3).join(", ")}${
        usage.templateNames.length > 3 ? "…" : ""
      })`,
    );
  }
  if (usage.revisionCount > 0) {
    parts.push(
      `${usage.revisionCount} saved version${usage.revisionCount === 1 ? "" : "s"}`,
    );
  }
  if (usage.moduleNames.length > 0) {
    parts.push(
      `modules (${usage.moduleNames.slice(0, 3).join(", ")}${
        usage.moduleNames.length > 3 ? "…" : ""
      })`,
    );
  }
  if (usage.brandKitWorkspaces.length > 0) {
    parts.push("brand kit logo");
  }
  if (parts.length === 0) {
    return "This image is still in use.";
  }
  return `Used in ${parts.join(", ")}.`;
}

export function AssetDeleteConfirm({
  pendingDelete,
  deleteUsage,
  isCheckingUsage,
  isPending,
  onOpenChange,
  onConfirm,
}: {
  pendingDelete: OrganizationAssetData | null;
  deleteUsage: OrganizationAssetUsageData | null;
  isCheckingUsage: boolean;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmModal
      open={pendingDelete !== null}
      onOpenChange={onOpenChange}
      title="Delete asset?"
      description={
        isCheckingUsage
          ? "Checking where this image is used…"
          : deleteUsage?.inUse
            ? `${formatAssetUsageMessage(deleteUsage)} Deleting replaces it with a placeholder in those places, then removes it from the library.`
            : pendingDelete
              ? `Remove “${pendingDelete.name}” from the organization library and storage.`
              : undefined
      }
      confirmLabel="Delete"
      variant="danger"
      isPending={isPending || isCheckingUsage}
      confirmDisabled={isCheckingUsage}
      cancelLabel="Cancel"
      onConfirm={onConfirm}
    />
  );
}
