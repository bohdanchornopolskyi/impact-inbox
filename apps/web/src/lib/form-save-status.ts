import type { SaveStatusTone } from "@repo/ui/client";

function unsavedLabel(count: number) {
  if (count === 0) {
    return "No unsaved changes";
  }

  return count === 1 ? "1 unsaved change" : `${count} unsaved changes`;
}

export function formSaveStatus({
  isSaving,
  hasErrors,
  dirtyCount,
}: {
  isSaving: boolean;
  hasErrors: boolean;
  dirtyCount: number;
}): { tone: SaveStatusTone; label: string } {
  if (isSaving) {
    return { tone: "saving", label: "Saving" };
  }

  if (hasErrors) {
    return { tone: "error", label: "Fix the highlighted fields" };
  }

  return {
    tone: dirtyCount > 0 ? "unsaved" : "saved",
    label: unsavedLabel(dirtyCount),
  };
}
