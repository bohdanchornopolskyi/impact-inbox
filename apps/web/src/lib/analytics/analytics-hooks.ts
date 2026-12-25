"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { CampaignData } from "@repo/shared";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import {
  getCampaignAnalytics,
  getTemplateAnalytics,
} from "@/lib/api/analytics-api";
import { campaignPollInterval } from "@/lib/campaigns/campaign-state";

export function useCampaignAnalytics({
  id,
  status,
}: Pick<CampaignData, "id" | "status">) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    // The status is in the key so the counts load once more when sending ends.
    queryKey: ["campaign-analytics", workspace.id, id, status, token],
    queryFn: () => getCampaignAnalytics(token, workspace.id, id),
    enabled: Boolean(token),
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
    refetchInterval: campaignPollInterval(status),
  });
}

export function useTemplateAnalytics(templateId: string) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: ["template-analytics", workspace.id, templateId, token],
    queryFn: () => getTemplateAnalytics(token, workspace.id, templateId),
    enabled: Boolean(token),
    refetchOnMount: "always",
  });
}
