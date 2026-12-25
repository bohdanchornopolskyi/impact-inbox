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

  return useMutation({
    mutationFn: (providerId: string) =>
      deleteSendProvider(token, workspace.id, providerId),
    onSuccess: useInvalidateSendProviders(),
  });
}

export function useTestSendProvider() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useMutation({
    mutationFn: (providerId: string) =>
      testSendProvider(token, workspace.id, providerId),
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
