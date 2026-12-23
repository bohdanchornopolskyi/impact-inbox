"use client";

import { useMemo } from "react";
import { TriangleAlert } from "lucide-react";
import {
  buildKnownMergeTagNames,
  checkEmailCompliance,
  findUnknownMergeTagsInContent,
  formatMergeTag,
  isEmptyModuleSection,
  type EmailCompliance,
} from "@repo/shared";
import { Popover } from "@repo/ui/client";
import { useWorkspace } from "@/contexts/workspace-context";
import { useContactAttributeKeys } from "@/lib/contacts/contact-hooks";
import { useBuilder } from "./builder-provider";

const POSTAL_ADDRESS_ISSUES = {
  missing:
    "No postal address. Add it to a footer block. If you use {{physicalAddress}}, set the address in Workspace settings.",
  placeholder:
    "The footer has a placeholder postal address. Replace it with your real one.",
};

function complianceIssues({
  hasUnsubscribeLink,
  postalAddress: { status },
}: EmailCompliance): string[] {
  return [
    ...(hasUnsubscribeLink
      ? []
      : [
          "No unsubscribe link. Set the Unsubscribe URL in a footer block to {{unsubscribeUrl}}.",
        ]),
    ...(status === "ok" ? [] : [POSTAL_ADDRESS_ISSUES[status]]),
  ];
}

export function BuilderIssuesButton() {
  const { workspace } = useWorkspace();
  const content = useBuilder((s) => s.content);
  const attributeKeysQuery = useContactAttributeKeys();

  const unknownTags = useMemo(() => {
    const knownTags = buildKnownMergeTagNames(
      attributeKeysQuery.data?.keys ?? [],
    );
    return findUnknownMergeTagsInContent(content, knownTags);
  }, [attributeKeysQuery.data?.keys, content]);

  const requirements = useMemo(
    () =>
      content.body.every(isEmptyModuleSection)
        ? []
        : complianceIssues(
            checkEmailCompliance(content, workspace.physicalAddress),
          ),
    [content, workspace.physicalAddress],
  );
  const issueCount = unknownTags.length + requirements.length;

  if (issueCount === 0) {
    return null;
  }

  return (
    <Popover
      align="end"
      className="w-72 p-3"
      triggerClassName="h-control-md gap-1.5 border-warning-500/40 bg-warning-50 px-3 font-medium text-warning-700 hover:border-warning-500/60 hover:bg-warning-50"
      trigger={
        <>
          <TriangleAlert className="size-3.75" strokeWidth={1.5} aria-hidden />
          {issueCount} {issueCount === 1 ? "issue" : "issues"}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {requirements.length > 0 ? (
          <div>
            <p className="text-xs font-semibold text-text">
              Required in marketing email
            </p>
            <ul className="mt-1 flex flex-col gap-1.5">
              {requirements.map((issue) => (
                <li key={issue} className="text-xs text-text-2">
                  {issue}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {unknownTags.length > 0 ? (
          <div>
            <p className="text-xs font-semibold text-text">Unknown merge tags</p>
            <p className="mt-1 text-xs text-text-2">
              These tags don&apos;t match any contact field.
            </p>
            <ul className="mt-2 flex flex-col gap-1">
              {unknownTags.map((tag) => (
                <li key={tag} className="font-mono text-xs text-warning-700">
                  {formatMergeTag(tag)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Popover>
  );
}
