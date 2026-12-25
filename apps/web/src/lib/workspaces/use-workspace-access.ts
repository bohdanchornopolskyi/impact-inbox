import { hasWorkspaceRoleAtLeast } from "@repo/shared";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import { isTemplateAccessMode } from "@/lib/org/template-access-mode";

export function useWorkspaceAccess(): {
  locked: boolean;
  canManage: boolean;
  canEdit: boolean;
} {
  const { workspace } = useWorkspace();
  const { organizations } = useSession();
  const organization = organizations.find(
    (item) => item.id === workspace.organizationId,
  );
  const locked = organization ? isTemplateAccessMode(organization) : false;
  const canManage = hasWorkspaceRoleAtLeast(workspace.role, ["admin", "owner"]);

  return { locked, canManage, canEdit: canManage && !locked };
}
