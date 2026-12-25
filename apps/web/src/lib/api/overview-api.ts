import type { WorkspaceOverviewData } from "@repo/shared";
import { apiRequest } from "@/lib/api-client";

export function getWorkspaceOverview(
  token: string,
  workspaceId: string,
): Promise<WorkspaceOverviewData> {
  return apiRequest<WorkspaceOverviewData>(
    `/workspaces/${workspaceId}/overview`,
    { token },
  );
}
