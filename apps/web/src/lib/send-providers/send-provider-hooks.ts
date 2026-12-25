"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateSendProviderInput,
  TemplateTestSendInput,
  UpdateSendProviderInput,
} from "@repo/shared";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import {
  createSendProvider,
  deleteSendProvider,
  listSendProviders,
  testSendProvider,
  testSendTemplate,
  updateSendProvider,
} from "@/lib/api/send-providers-api";
import { useToastMutation } from "@/lib/use-toast-mutation";
import { showToast } from "@/stores/toast-store";

function sendProvidersKey(workspaceId: string) {
  return ["send-providers", workspaceId] as const;
}

export function useSendProviders() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: [...sendProvidersKey(workspace.id), token],
    queryFn: () => listSendProviders(token, workspace.id),
    enabled: Boolean(token),
  });
}

function useInvalidateSendProviders() {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return () =>
    queryClient.invalidateQueries({ queryKey: sendProvidersKey(workspace.id) });
}

export function useCreateSendProvider() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useMutation({
    mutationFn: (input: CreateSendProviderInput) =>
      createSendProvider(token, workspace.id, input),
    onSuccess: useInvalidateSendProviders(),
  });
}

export function useUpdateSendProvider() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useMutation({
    mutationFn: ({
      providerId,
      input,
    }: {
      providerId: string;
      input: UpdateSendProviderInput;
    }) => updateSendProvider(token, workspace.id, providerId, input),
    onSuccess: useInvalidateSendProviders(),
  });
}

export function useDeleteSendProvider() {
  const { token } = useSession();
  const { workspace } = useWorkspace();
  const invalidateSendProviders = useInvalidateSendProviders();

  return useToastMutation({
    mutationFn: async (providerId: string) => {
      await deleteSendProvider(token, workspace.id, providerId);
      // Stay pending until the list no longer shows the deleted provider.
      await invalidateSendProviders();
    },
    successMessage: "Send provider deleted",
    errorMessage: "Could not delete send provider",
  });
}

export function useTestSendProvider() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useToastMutation({
    mutationFn: (providerId: string) =>
      testSendProvider(token, workspace.id, providerId),
    errorMessage: "Could not send the test email",
    onSuccess: ({ sentTo }) => showToast(`Test email sent to ${sentTo}`),
  });
}

export function useTestSendTemplate(templateId: string) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useMutation({
    mutationFn: (input: TemplateTestSendInput) =>
      testSendTemplate(token, workspace.id, templateId, input),
  });
}
