"use client";

import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import {
  createTemplateLayoutContent,
  TEMPLATE_LAYOUTS,
  type TemplateLayoutId,
} from "@repo/shared";
import { TemplateThumbnail } from "@/components/template-builder/template-thumbnail";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import { previewTemplateContent } from "@/lib/api/templates-api";

export type TemplateLayoutChoice = TemplateLayoutId | "blank";

type TemplateLayoutPickerProps = {
  value: TemplateLayoutChoice;
  onChange: (value: TemplateLayoutChoice) => void;
};

export function TemplateLayoutPicker({
  value,
  onChange,
}: TemplateLayoutPickerProps) {
  const { token } = useSession();
  const { workspace } = useWorkspace();
  const [layouts] = useState(() =>
    TEMPLATE_LAYOUTS.map((layout) => ({
      ...layout,
      content: createTemplateLayoutContent(layout.id, {
        workspaceName: workspace.name,
        physicalAddress: workspace.physicalAddress,
        brandKit: workspace.brandKit,
      }),
    })),
  );
  const previews = useQueries({
    queries: layouts.map(({ content }) => ({
      queryKey: ["template-layout-preview", workspace.id, content],
      queryFn: () => previewTemplateContent(token, workspace.id, { content }),
      enabled: Boolean(token),
      staleTime: Infinity,
      gcTime: 0,
    })),
  });

  const options = [
    { id: "blank" as const, label: "Blank", preview: null },
    ...layouts.map(({ id, label }, index) => ({
      id,
      label,
      preview: previews[index],
    })),
  ];

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-text">Layout</legend>
      <div className="-mx-1 grid max-h-[50vh] grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-3">
        {options.map(({ id, label, preview }) => (
          <label
            key={id}
            className="cursor-pointer rounded-lg text-sm text-text-2 has-[:checked]:font-medium has-[:checked]:text-text"
          >
            <input
              type="radio"
              name="layout"
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
              className="peer sr-only"
            />
            <span
              inert
              className="block rounded-lg peer-checked:ring-2 peer-checked:ring-accent peer-focus-visible:shadow-[var(--shadow-ring-accent)]"
            >
              {preview?.data ? (
                <TemplateThumbnail listPreviewHtml={preview.data.html} />
              ) : (
                <span
                  className={`block h-36 rounded-lg border border-border ${
                    preview?.isPending ? "animate-pulse bg-surface-sunken" : "bg-white"
                  }`}
                />
              )}
            </span>
            <span className="mt-1.5 block">{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
