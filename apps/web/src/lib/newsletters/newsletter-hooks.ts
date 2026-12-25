"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateNewsletterInput,
  UpdateNewsletterInput,
} from "@repo/shared";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import {
  createEdition,
  createNewsletter,
  deleteNewsletter,
  getNewsletter,
  listNewsletters,
  updateNewsletter,
} from "@/lib/api/newsletters-api";
import { useToastMutation } from "@/lib/use-toast-mutation";

export function useNewsletters() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: ["newsletters", workspace.id, token],
    queryFn: () => listNewsletters(token, workspace.id),
    enabled: Boolean(token),
    refetchOnMount: "always",
  });
}

export function useNewsletter(newsletterId: string) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: ["newsletter", workspace.id, newsletterId, token],
    queryFn: () => getNewsletter(token, workspace.id, newsletterId),
    enabled: Boolean(token && newsletterId),
    refetchOnMount: "always",
  });
}

export function useCreateNewsletter() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useToastMutation({
    mutationFn: (input: CreateNewsletterInput) =>
      createNewsletter(token, workspace.id, input),
    errorMessage: "Could not create newsletter",
  });
}

export function useUpdateNewsletter() {
  const { token } = useSession();
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return useToastMutation({
    mutationFn: ({
      newsletterId,
      input,
    }: {
      newsletterId: string;
      input: UpdateNewsletterInput;
    }) => updateNewsletter(token, workspace.id, newsletterId, input),
    successMessage: "Newsletter saved",
    errorMessage: "Could not save newsletter",
    onSuccess: (_newsletter, { newsletterId }) =>
      queryClient.invalidateQueries({
        queryKey: ["newsletter", workspace.id, newsletterId],
      }),
  });
}

export function useDeleteNewsletter() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useToastMutation({
    mutationFn: (newsletterId: string) =>
      deleteNewsletter(token, workspace.id, newsletterId),
    successMessage: "Newsletter deleted",
    errorMessage: "Could not delete newsletter",
  });
}

export function useCreateEdition() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useToastMutation({
    mutationFn: (newsletterId: string) =>
      createEdition(token, workspace.id, newsletterId),
    errorMessage: "Could not create edition",
  });
}
