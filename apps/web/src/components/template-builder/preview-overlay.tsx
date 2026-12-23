"use client";

import { useEffect, useState } from "react";
import { Eye, Monitor, Smartphone } from "lucide-react";
import {
  formatPhysicalAddress,
  resolveMergeTagsInHtml,
  resolveMergeTagsInText,
  type ContactData,
} from "@repo/shared";
import { ClosePanelButton, SegmentedControl } from "@repo/ui/client";
import {
  previewWidth,
  useRenderedPreview,
} from "@/lib/templates/use-rendered-preview";
import { useWorkspace } from "@/contexts/workspace-context";
import { useBuilder } from "./builder-provider";
import { PreviewContactPicker } from "./preview-contact-picker";

export function PreviewOverlay() {
  const content = useBuilder((s) => s.content);
  const previewOpen = useBuilder((s) => s.previewOpen);
  const previewDevice = useBuilder((s) => s.previewDevice);
  const setPreviewOpen = useBuilder((s) => s.setPreviewOpen);
  const setPreviewDevice = useBuilder((s) => s.setPreviewDevice);
  const { html } = useRenderedPreview(content, previewOpen);
  const { workspace } = useWorkspace();
  const [contact, setContact] = useState<ContactData | null>(null);

  useEffect(() => {
    if (!previewOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPreviewOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setPreviewOpen, previewOpen]);

  if (!previewOpen) {
    return null;
  }

  const width = previewWidth(previewDevice, content.settings);
  const subject = content.settings.subject ?? "";
  const mergeValues = contact && {
    ...contact.attributes,
    firstName: contact.firstName,
    lastName: contact.lastName,
    email: contact.email,
    unsubscribeUrl: "#",
    physicalAddress: formatPhysicalAddress(workspace.physicalAddress),
    listName: "Your list",
    workspaceName: workspace.name,
    currentYear: String(new Date().getFullYear()),
  };
  const shownSubject = mergeValues
    ? resolveMergeTagsInText(subject, mergeValues)
    : subject;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-neutral-900/90">
      <div className="flex h-12 items-center justify-between gap-4 bg-neutral-900 px-4 text-white">
        <p className="inline-flex min-w-0 items-center gap-2 text-ui-sm font-medium">
          <Eye className="size-4 shrink-0" strokeWidth={1.5} />
          <span className="truncate">{shownSubject || "Preview"}</span>
        </p>
        <div className="flex shrink-0 items-center gap-3">
          <PreviewContactPicker contact={contact} onChange={setContact} />
          <SegmentedControl
            value={previewDevice}
            onChange={(value) =>
              setPreviewDevice(value as "desktop" | "mobile")
            }
            options={[
              {
                value: "desktop",
                label: "Desktop",
                icon: <Monitor strokeWidth={1.5} />,
              },
              {
                value: "mobile",
                label: "Mobile",
                icon: <Smartphone strokeWidth={1.5} />,
              },
            ]}
          />
          <ClosePanelButton onClick={() => setPreviewOpen(false)} />
        </div>
      </div>
      <div className="flex flex-1 items-start justify-center overflow-auto p-8">
        <iframe
          title="Full preview"
          className="bg-white shadow-card"
          style={{ width, minHeight: 720 }}
          srcDoc={
            mergeValues ? resolveMergeTagsInHtml(html, mergeValues) : html
          }
          sandbox=""
        />
      </div>
    </div>
  );
}
