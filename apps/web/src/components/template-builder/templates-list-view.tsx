"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Button,
  Card,
  DropdownMenu,
  EmptyState,
  Input,
  PageHeader,
  SegmentedControl,
  Skeleton,
} from "@repo/ui/client";
import { hasWorkspaceRoleAtLeast } from "@repo/shared";
import { useWorkspace } from "@/contexts/workspace-context";
import { formatDateTime } from "@/lib/format-date";
import {
  useDuplicateTemplate,
  useTemplates,
} from "@/lib/templates/template-hooks";
import { useToast } from "@/components/ui/toast";
import { ArchiveTemplateModal } from "@/components/template-builder/modals/archive-template-modal";
import { CreateTemplateModal } from "@/components/template-builder/modals/create-template-modal";
import { RenameTemplateModal } from "@/components/template-builder/modals/rename-template-modal";
import { RestoreTemplateModal } from "@/components/template-builder/modals/restore-template-modal";
import { TemplateThumbnail } from "@/components/template-builder/template-thumbnail";
import { WorkspacePageShell } from "@/components/app/workspace-page-chrome";

function toUpdatedAtToken(updatedAt: Date | string): string {
  return updatedAt instanceof Date ? updatedAt.toISOString() : String(updatedAt);
}

type ActionTarget = {
  id: string;
  name: string;
  updatedAt: string;
  kind: "rename" | "archive" | "restore";
};

export function TemplatesListView() {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const canEdit = hasWorkspaceRoleAtLeast(workspace.role, ["admin", "owner"]);
  const [filter, setFilter] = useState<"active" | "archived">("active");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [actionTarget, setActionTarget] = useState<ActionTarget | null>(null);

  const templatesQuery = useTemplates({ archived: filter === "archived" });
  const duplicateTemplate = useDuplicateTemplate();
  const { showToast, showError } = useToast();

  function handleDuplicate(templateId: string) {
    duplicateTemplate.mutate(templateId, {
      onSuccess: (template) => showToast(`Duplicated as ${template.name}`),
      onError: () => showError("Could not duplicate template"),
    });
  }

  const filteredTemplates = useMemo(() => {
    const query = search.trim().toLowerCase();
    const templates = templatesQuery.data ?? [];

    if (!query) {
      return templates;
    }

    return templates.filter((template) =>
      template.name.toLowerCase().includes(query),
    );
  }, [search, templatesQuery.data]);

  return (
    <WorkspacePageShell>
      <PageHeader
        className="mb-5"
        title="Templates"
        description="Design and reuse email layouts for your campaigns."
        actions={
          canEdit ? (
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              New template
            </Button>
          ) : null
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="w-full max-w-xs flex-1">
          <Input
            placeholder="Search templates"
            type="search"
            aria-label="Search templates"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <SegmentedControl
          value={filter}
          onChange={(value) => setFilter(value as "active" | "archived")}
          options={[
            { value: "active", label: "Active" },
            { value: "archived", label: "Archived" },
          ]}
        />
      </div>

      {templatesQuery.isLoading ? (
        <Skeleton />
      ) : filteredTemplates.length === 0 ? (
        <EmptyState
          title={filter === "archived" ? "No archived templates" : "No templates yet"}
          description={
            filter === "archived"
              ? "Archived templates appear here."
              : "Create your first email template to start building campaigns."
          }
          action={
            canEdit && filter === "active" ? (
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                New template
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredTemplates.map((template) => (
            <Card key={template.id} className="overflow-hidden p-0">
              <Link
                href={`/${workspace.slug}/templates/${template.id}`}
                className="block p-4 pb-3"
              >
                <TemplateThumbnail listPreviewHtml={template.listPreviewHtml} />
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-ui-md font-semibold text-text-primary">
                      {template.name}
                    </h3>
                    <p className="mt-0.5 font-mono text-ui-xs text-text-tertiary">
                      Updated {formatDateTime(template.updatedAt)}
                    </p>
                  </div>
                </div>
              </Link>
              <div className="flex items-center justify-between border-t border-border-subtle py-1 pr-2 pl-4">
                <Link
                  href={`/${workspace.slug}/templates/${template.id}/results`}
                  aria-label={`Results for ${template.name}`}
                  className="text-sm text-text-2 hover:underline"
                >
                  Results
                </Link>
                {canEdit ? (
                  <DropdownMenu
                    trigger={
                      <span className="text-ui-sm text-text-tertiary">···</span>
                    }
                    items={[
                      {
                        label: "Open",
                        onSelect: () => {
                          router.push(
                            `/${workspace.slug}/templates/${template.id}`,
                          );
                        },
                      },
                      ...(filter === "active"
                        ? [
                            {
                              label: "Rename",
                              onSelect: () =>
                                setActionTarget({
                                  id: template.id,
                                  name: template.name,
                                  updatedAt: toUpdatedAtToken(template.updatedAt),
                                  kind: "rename" as const,
                                }),
                            },
                            {
                              label: "Duplicate",
                              onSelect: () => handleDuplicate(template.id),
                            },
                            {
                              label: "Archive",
                              destructive: true,
                              separatorBefore: true,
                              onSelect: () =>
                                setActionTarget({
                                  id: template.id,
                                  name: template.name,
                                  updatedAt: toUpdatedAtToken(template.updatedAt),
                                  kind: "archive" as const,
                                }),
                            },
                          ]
                        : [
                            {
                              label: "Restore",
                              onSelect: () =>
                                setActionTarget({
                                  id: template.id,
                                  name: template.name,
                                  updatedAt: toUpdatedAtToken(template.updatedAt),
                                  kind: "restore" as const,
                                }),
                            },
                          ]),
                    ]}
                  />
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      <CreateTemplateModal open={createOpen} onOpenChange={setCreateOpen} />

      {actionTarget
        ? (() => {
            switch (actionTarget.kind) {
              case "rename":
                return (
                  <RenameTemplateModal
                    open
                    onOpenChange={(open) => {
                      if (!open) {
                        setActionTarget(null);
                      }
                    }}
                    templateId={actionTarget.id}
                    currentName={actionTarget.name}
                    expectedUpdatedAt={actionTarget.updatedAt}
                  />
                );
              case "archive":
                return (
                  <ArchiveTemplateModal
                    open
                    onOpenChange={(open) => {
                      if (!open) {
                        setActionTarget(null);
                      }
                    }}
                    templateId={actionTarget.id}
                    templateName={actionTarget.name}
                    expectedUpdatedAt={actionTarget.updatedAt}
                    onArchived={() => setActionTarget(null)}
                  />
                );
              case "restore":
                return (
                  <RestoreTemplateModal
                    open
                    onOpenChange={(open) => {
                      if (!open) {
                        setActionTarget(null);
                      }
                    }}
                    templateId={actionTarget.id}
                    templateName={actionTarget.name}
                    expectedUpdatedAt={actionTarget.updatedAt}
                    onRestored={() => setActionTarget(null)}
                  />
                );
            }
          })()
        : null}
    </WorkspacePageShell>
  );
}
