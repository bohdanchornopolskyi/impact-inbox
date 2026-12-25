"use client";

import { useQuery } from "@tanstack/react-query";
import { ErrorState, Modal, Skeleton } from "@repo/ui/client";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import { previewTemplate } from "@/lib/api/templates-api";

export function TemplatePreviewModal({
  templateId,
  templateName,
  onClose,
}: {
  templateId: string;
  templateName: string;
  onClose: () => void;
}) {
  const { token } = useSession();
  const { workspace } = useWorkspace();
  const previewQuery = useQuery({
    queryKey: ["template-preview", workspace.id, templateId, token],
    queryFn: () => previewTemplate(token, workspace.id, templateId),
    staleTime: 0,
  });

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title={templateName}
      className="max-w-180"
    >
      {previewQuery.data ? (
        <iframe
          title={`Preview of ${templateName}`}
          srcDoc={previewQuery.data.html}
          sandbox=""
          className="h-[65vh] w-full rounded-lg border border-border bg-white"
        />
      ) : previewQuery.isError ? (
        <ErrorState
          title="We couldn't load the preview"
          onRetry={() => void previewQuery.refetch()}
        />
      ) : (
        <Skeleton />
      )}
    </Modal>
  );
}
