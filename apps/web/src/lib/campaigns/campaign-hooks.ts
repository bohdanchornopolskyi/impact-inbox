"use client";

import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  CampaignDetailData,
  CreateCampaignInput,
  ListCampaignsQuery,
  UpdateCampaignInput,
} from "@repo/shared";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import {
  cancelCampaign,
  createCampaign,
  deleteCampaign,
  duplicateCampaign,
  getCampaign,
  getCampaignAudience,
  listCampaigns,
  scheduleCampaign,
  sendCampaign,
  testSendCampaign,
  updateCampaign,
} from "@/lib/api/campaigns-api";
import { listSendProviders } from "@/lib/api/send-providers-api";
import { campaignQueryKeys } from "@/lib/campaigns/campaign-query-keys";
import { campaignPollInterval } from "@/lib/campaigns/campaign-state";
import { useToastMutation } from "@/lib/use-toast-mutation";
import { showToast } from "@/stores/toast-store";

export function useCampaigns(query: ListCampaignsQuery = {}) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: campaignQueryKeys.campaigns(workspace.id, query, token),
    queryFn: () => listCampaigns(token, workspace.id, query),
    enabled: Boolean(token),
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
  });
}

export function useCampaign(campaignId: string) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: campaignQueryKeys.campaign(workspace.id, campaignId, token),
    queryFn: () => getCampaign(token, workspace.id, campaignId),
    enabled: Boolean(token && campaignId),
    refetchOnMount: "always",
    refetchInterval: (query) => campaignPollInterval(query.state.data?.status),
  });
}

/** The API counts the saved list, so `listId` must be the saved one. */
export function useCampaignAudience(campaignId: string, listId: string | null) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: campaignQueryKeys.audience(
      workspace.id,
      campaignId,
      listId,
      token,
    ),
    queryFn: () => getCampaignAudience(token, workspace.id, campaignId),
    enabled: Boolean(token && listId),
    staleTime: 0,
  });
}

/** Reads the campaign and its eligible count again, right before a send. */
export function useFreshCampaign(campaignId: string) {
  const { token } = useSession();
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return async () => {
    const campaign = await queryClient.fetchQuery({
      queryKey: campaignQueryKeys.campaign(workspace.id, campaignId, token),
      queryFn: () => getCampaign(token, workspace.id, campaignId),
      staleTime: 0,
    });
    if (!campaign.listId) {
      return { campaign, eligibleCount: 0 };
    }
    const { eligibleCount } = await queryClient.fetchQuery({
      queryKey: campaignQueryKeys.audience(
        workspace.id,
        campaignId,
        campaign.listId,
        token,
      ),
      queryFn: () => getCampaignAudience(token, workspace.id, campaignId),
      staleTime: 0,
    });
    return { campaign, eligibleCount };
  };
}

export function useSendProviders() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: campaignQueryKeys.sendProviders(workspace.id, token),
    queryFn: () => listSendProviders(token, workspace.id),
    enabled: Boolean(token),
    refetchOnMount: "always",
  });
}

function useCampaignMutation<TInput>(
  campaignId: string,
  request: (
    token: string,
    workspaceId: string,
    campaignId: string,
    input: TInput,
  ) => Promise<CampaignDetailData>,
  messages: { successMessage?: string; errorMessage: string },
) {
  const { token } = useSession();
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const queryKey = campaignQueryKeys.campaign(workspace.id, campaignId, token);

  return useToastMutation({
    ...messages,
    mutationFn: async (input: TInput) => {
      const campaign = await request(token, workspace.id, campaignId, input);
      // A read that started earlier must not put the old status back.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, campaign);
      return campaign;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["campaigns", workspace.id],
      });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}

export function useUpdateCampaign(campaignId: string) {
  return useCampaignMutation<UpdateCampaignInput>(campaignId, updateCampaign, {
    successMessage: "Campaign saved",
    errorMessage: "Could not save campaign",
  });
}

export function useSendCampaign(campaignId: string) {
  return useCampaignMutation<void>(campaignId, sendCampaign, {
    successMessage: "Campaign is sending",
    errorMessage: "Could not send campaign",
  });
}

export function useScheduleCampaign(campaignId: string) {
  return useCampaignMutation<{ scheduledAt: string }>(
    campaignId,
    scheduleCampaign,
    {
      successMessage: "Campaign scheduled",
      errorMessage: "Could not schedule campaign",
    },
  );
}

export function useCancelCampaign(campaignId: string) {
  return useCampaignMutation<void>(campaignId, cancelCampaign, {
    successMessage: "Schedule canceled. The campaign is a draft again.",
    errorMessage: "Could not cancel the schedule",
  });
}

export function useCreateCampaign() {
  const { token } = useSession();
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return useToastMutation({
    mutationFn: (input: CreateCampaignInput) =>
      createCampaign(token, workspace.id, input),
    errorMessage: "Could not create campaign",
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["campaigns", workspace.id],
      });
    },
  });
}

export function useDuplicateCampaign() {
  const { token } = useSession();
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return useToastMutation({
    mutationFn: (campaignId: string) =>
      duplicateCampaign(token, workspace.id, campaignId),
    successMessage: "Campaign duplicated",
    errorMessage: "Could not duplicate campaign",
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["campaigns", workspace.id],
      });
    },
  });
}

export function useDeleteCampaign() {
  const { token } = useSession();
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return useToastMutation({
    mutationFn: (campaignId: string) =>
      deleteCampaign(token, workspace.id, campaignId),
    successMessage: "Draft deleted",
    errorMessage: "Could not delete draft",
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["campaigns", workspace.id],
      });
    },
  });
}

export function useTestSendCampaign(campaignId: string) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useToastMutation({
    mutationFn: () => testSendCampaign(token, workspace.id, campaignId),
    errorMessage: "Could not send test",
    onSuccess: ({ sentTo }) => showToast(`Test sent to ${sentTo}`),
  });
}
