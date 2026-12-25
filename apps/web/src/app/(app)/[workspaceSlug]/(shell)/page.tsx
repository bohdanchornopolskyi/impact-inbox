"use client";

import { PageHeader } from "@repo/ui/client";
import { TrialBanner } from "@/components/app/trial-banner";
import { WorkspacePageShell } from "@/components/app/workspace-page-chrome";
import { WorkspaceOverview } from "@/components/workspace/workspace-overview";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import { formatRoleLabel } from "@/lib/members/format-role-label";

export default function WorkspaceHomePage() {
  const { workspace } = useWorkspace();
  const { organizations } = useSession();
  const organization = organizations.find(
    (item) => item.id === workspace.organizationId,
  );

  return (
    <WorkspacePageShell className="flex flex-col gap-8">
      {organization ? <TrialBanner organization={organization} /> : null}

      <PageHeader
        title={workspace.name}
        description={`Signed in as ${formatRoleLabel(workspace.role)}.`}
      />

      <WorkspaceOverview />
    </WorkspacePageShell>
  );
}
