"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type {
  OrganizationDetailData,
  WorkspaceListItemData,
} from "@repo/shared";
import { hasOrganizationRoleAtLeast } from "@repo/shared";
import { Button, Card, CardBody, PageHeader } from "@repo/ui/client";
import { CreateWorkspaceModal } from "@/components/org/create-workspace-modal";
import { OrgMembersSection } from "@/components/org/org-members-section";
import { WorkspacePageShell } from "@/components/app/workspace-page-chrome";
import { formatDateTime } from "@/lib/format-date";
import { formatRoleLabel } from "@/lib/members/format-role-label";

type OrganizationSettingsViewProps = {
  organization: OrganizationDetailData;
  organizationWorkspaces: WorkspaceListItemData[];
};

export function OrganizationSettingsView({
  organization,
  organizationWorkspaces,
}: OrganizationSettingsViewProps) {
  const canManage = hasOrganizationRoleAtLeast(organization.role, [
    "owner",
    "org_admin",
  ]);
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const defaultWorkspace = organizationWorkspaces[0];

  const workspaceLinks = useMemo(
    () =>
      [...organizationWorkspaces].sort((left, right) =>
        left.name.localeCompare(right.name),
      ),
    [organizationWorkspaces],
  );

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <WorkspacePageShell className="flex flex-col gap-8">
        <PageHeader
          className="mb-5"
          title={organization.name}
          description={`Your role: ${formatRoleLabel(organization.role)}`}
        />

        <Card>
          <CardBody>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-2xs font-medium tracking-wide text-text-3 uppercase">
                  Plan
                </dt>
                <dd className="mt-1 text-sm text-text">
                  {organization.planTier ?? "Trial / unpaid"}
                </dd>
              </div>
              <div>
                <dt className="text-2xs font-medium tracking-wide text-text-3 uppercase">
                  Trial ends
                </dt>
                <dd className="mt-1 text-sm text-text">
                  {formatDateTime(organization.trialEndsAt)}
                </dd>
              </div>
              <div>
                <dt className="text-2xs font-medium tracking-wide text-text-3 uppercase">
                  Workspaces
                </dt>
                <dd className="mt-1 text-sm text-text">
                  {organizationWorkspaces.length}
                </dd>
              </div>
              <div>
                <dt className="text-2xs font-medium tracking-wide text-text-3 uppercase">
                  Created
                </dt>
                <dd className="mt-1 text-sm text-text">
                  {formatDateTime(organization.createdAt)}
                </dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-text">Workspaces</h2>
              <p className="mt-1 text-sm text-text-2">
                Workspaces in this organization.
              </p>
            </div>
            {canManage ? (
              <Button variant="primary" onClick={() => setCreateWorkspaceOpen(true)}>
                Create workspace
              </Button>
            ) : null}
          </div>

          {workspaceLinks.length === 0 ? (
            <p className="text-sm text-text-2">No workspaces yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {workspaceLinks.map((workspace) => (
                <li key={workspace.id}>
                  <Link
                    href={`/${workspace.slug}`}
                    className="flex items-center justify-between px-4 py-3 text-sm hover:bg-surface-sunken"
                  >
                    <span className="font-medium text-text">{workspace.name}</span>
                    <span className="text-text-3">{workspace.slug}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <OrgMembersSection orgId={organization.id} canManage={canManage} />

        {defaultWorkspace ? (
          <Link
            href={`/${defaultWorkspace.slug}`}
            className="inline-flex w-fit text-sm font-medium text-text underline-offset-4 hover:underline"
          >
            Back to {defaultWorkspace.name}
          </Link>
        ) : null}

        <CreateWorkspaceModal
          open={createWorkspaceOpen}
          onOpenChange={setCreateWorkspaceOpen}
          organizationId={organization.id}
        />
      </WorkspacePageShell>
    </main>
  );
}
