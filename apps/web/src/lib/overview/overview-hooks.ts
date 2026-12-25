"use client";

import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import { getWorkspaceOverview } from "@/lib/overview/overview-api";

export function useWorkspaceOverview() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: ["workspace-overview", workspace.id, token],
    queryFn: () => getWorkspaceOverview(token, workspace.id),
    enabled: Boolean(token),
    refetchOnMount: "always",
  });
}
