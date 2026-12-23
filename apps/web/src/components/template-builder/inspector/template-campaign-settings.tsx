"use client";

import { useMemo } from "react";
import { checkEmailCompliance } from "@repo/shared";
import { CollapsibleSection } from "@repo/ui/client";
import { useWorkspace } from "@/contexts/workspace-context";
import { useBuilder } from "../builder-provider";
import { TextField } from "./fields";

export function TemplateCampaignSettings() {
  const { workspace } = useWorkspace();
  const canEdit = useBuilder((s) => s.canEdit);
  const content = useBuilder((s) => s.content);
  const updateSettings = useBuilder((s) => s.updateSettings);
  const selectBlock = useBuilder((s) => s.selectBlock);
  const setInspectorMode = useBuilder((s) => s.setInspectorMode);
  const { hasUnsubscribeLink, postalAddress } = useMemo(
    () => checkEmailCompliance(content, workspace.physicalAddress),
    [content, workspace.physicalAddress],
  );
  const { footerId } = postalAddress;

  return (
    <>
      <CollapsibleSection title="Sender" defaultOpen>
        <div className="flex flex-col gap-3">
          <TextField
            label="From name"
            value={content.settings.fromName ?? ""}
            disabled={!canEdit}
            hint="Shown in the inbox preview above the email."
            onChange={(value) => {
              if (canEdit) {
                updateSettings({ fromName: value });
              }
            }}
          />
          <p className="text-[11.5px] leading-snug text-text-2">
            From email, reply-to, tracking, UTM and plain-text settings are
            hidden because sending isn&apos;t available yet.
          </p>
        </div>
      </CollapsibleSection>
      <CollapsibleSection title="Compliance" defaultOpen>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-text-2">Postal address</span>
              {footerId ? (
                <button
                  type="button"
                  className="text-xs font-medium text-accent"
                  onClick={() => {
                    selectBlock(footerId);
                    setInspectorMode("block");
                  }}
                >
                  Edit
                </button>
              ) : null}
            </div>
            <p className="text-xs text-text">
              {postalAddress.address ||
                "Missing. Add your postal address to a footer block."}
            </p>
            {postalAddress.status === "placeholder" ? (
              <p className="text-xs text-warning-700">
                This is a placeholder. Replace it with your real address.
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-text-2">Unsubscribe link</span>
            <p className="text-xs text-text">
              {hasUnsubscribeLink
                ? "Included in this email."
                : "Missing. Set the Unsubscribe URL in a footer block."}
            </p>
          </div>
        </div>
      </CollapsibleSection>
    </>
  );
}
