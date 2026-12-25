import type { SendProviderData } from "@repo/shared";
import { apiRequest } from "@/lib/api-client";

export function listSendProviders(
  token: string,
  workspaceId: string,
): Promise<SendProviderData[]> {
  return apiRequest<SendProviderData[]>(
    `/workspaces/${workspaceId}/send-providers`,
    { token },
  );
}
