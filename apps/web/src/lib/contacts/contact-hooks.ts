"use client";

import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  AddListMemberInput,
  ContactDetailData,
  ContactListData,
  CreateContactInput,
  CreateContactListInput,
  ExecuteImportInput,
  ListContactsQuery,
  UpdateContactInput,
  UpdateContactListInput,
} from "@repo/shared";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import {
  addListMember,
  createContact,
  createContactList,
  deleteContact,
  deleteContactList,
  executeContactImport,
  getContact,
  getContactAttributeKeys,
  getContactImportJob,
  getContactList,
  listContactLists,
  listContacts,
  listListMembers,
  previewContactImport,
  removeListMember,
  resendListConfirm,
  updateContact,
  updateContactList,
  updateListMemberStatus,
  type ListMembersQuery,
} from "@/lib/api/contacts-api";
import {
  contactDataKeys,
  contactQueryKeys,
} from "@/lib/contacts/contact-query-keys";
import { useToastMutation } from "@/lib/use-toast-mutation";

function useInvalidateContactData() {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return (refetchType: "active" | "none" = "active") => {
    for (const queryKey of contactDataKeys(workspace.id)) {
      void queryClient.invalidateQueries({ queryKey, refetchType });
    }
  };
}

export function useContacts(query: ListContactsQuery = {}) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: contactQueryKeys.contacts(workspace.id, query, token),
    queryFn: () => listContacts(token, workspace.id, query),
    enabled: Boolean(token),
    placeholderData: keepPreviousData,
  });
}

export function useContactAttributeKeys() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: contactQueryKeys.attributeKeys(workspace.id, token),
    queryFn: () => getContactAttributeKeys(token, workspace.id),
    enabled: Boolean(token),
  });
}

export function useContact(contactId: string) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: contactQueryKeys.contact(workspace.id, contactId, token),
    queryFn: () => getContact(token, workspace.id, contactId),
    enabled: Boolean(token && contactId),
  });
}

export function useContactLists() {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: contactQueryKeys.lists(workspace.id, token),
    queryFn: () => listContactLists(token, workspace.id),
    enabled: Boolean(token),
  });
}

export function useContactList(listId: string) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: contactQueryKeys.list(workspace.id, listId, token),
    queryFn: () => getContactList(token, workspace.id, listId),
    enabled: Boolean(token && listId),
  });
}

export function useListMembers(listId: string, query: ListMembersQuery) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useQuery({
    queryKey: contactQueryKeys.listMembers(workspace.id, listId, query, token),
    queryFn: () => listListMembers(token, workspace.id, listId, query),
    enabled: Boolean(token && listId),
    placeholderData: keepPreviousData,
  });
}

export function useContactImportJob(importId: string | null) {
  const { token } = useSession();
  const { workspace } = useWorkspace();
  const invalidateContactData = useInvalidateContactData();

  return useQuery({
    queryKey: contactQueryKeys.importJob(workspace.id, importId, token),
    queryFn: async () => {
      const job = await getContactImportJob(token, workspace.id, importId!);
      // A large import adds contacts after the request that started it.
      if (job.status !== "processing") {
        invalidateContactData();
      }
      return job;
    },
    enabled: Boolean(token && importId),
    refetchInterval: ({ state: { data } }) =>
      !data || data.status === "processing" ? 2000 : false,
  });
}

type ContactMutationOptions = {
  successMessage?: string;
  errorMessage: string;
  /** The page of a deleted record would load it again and flash "not found". */
  refetchType?: "none";
};

function useContactMutation<TInput, TData>(
  request: (
    token: string,
    workspaceId: string,
    input: TInput,
  ) => Promise<TData>,
  { refetchType, ...messages }: ContactMutationOptions,
) {
  const { token } = useSession();
  const { workspace } = useWorkspace();
  const invalidateContactData = useInvalidateContactData();

  return useToastMutation({
    ...messages,
    mutationFn: (input: TInput) => request(token, workspace.id, input),
    onSuccess: () => invalidateContactData(refetchType),
  });
}

export function useCreateContact() {
  return useContactMutation<CreateContactInput, ContactDetailData>(
    createContact,
    {
      successMessage: "Contact created",
      errorMessage: "Could not create contact",
    },
  );
}

export function useUpdateContact(
  contactId: string,
  messages: Pick<ContactMutationOptions, "successMessage" | "errorMessage">,
) {
  const queryClient = useQueryClient();

  return useContactMutation(
    async (token, workspaceId, input: UpdateContactInput) => {
      const queryKey = contactQueryKeys.contact(workspaceId, contactId, token);
      const contact = await updateContact(token, workspaceId, contactId, input);
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, contact);
      return contact;
    },
    messages,
  );
}

export function useDeleteContact() {
  return useContactMutation(deleteContact, {
    successMessage: "Contact deleted",
    errorMessage: "Could not delete contact",
    refetchType: "none",
  });
}

export function useCreateContactList() {
  return useContactMutation<CreateContactListInput, ContactListData>(
    createContactList,
    {
      successMessage: "List created",
      errorMessage: "Could not create list",
    },
  );
}

export function useUpdateContactList(listId: string) {
  return useContactMutation(
    (token, workspaceId, input: UpdateContactListInput) =>
      updateContactList(token, workspaceId, listId, input),
    {
      successMessage: "List saved",
      errorMessage: "Could not save list",
    },
  );
}

export function useDeleteContactList() {
  return useContactMutation(deleteContactList, {
    successMessage: "List deleted",
    errorMessage: "Could not delete list",
    refetchType: "none",
  });
}

export function useAddListMember(listId: string) {
  return useContactMutation(
    (token, workspaceId, input: AddListMemberInput) =>
      addListMember(token, workspaceId, listId, input),
    { errorMessage: "Could not add contact" },
  );
}

export function useUnsubscribeListMember(listId: string) {
  return useContactMutation(
    (token, workspaceId, contactId: string) =>
      updateListMemberStatus(token, workspaceId, listId, contactId, {
        status: "unsubscribed",
      }),
    {
      successMessage: "Contact unsubscribed from this list",
      errorMessage: "Could not unsubscribe contact",
    },
  );
}

export function useRemoveListMember(listId: string) {
  return useContactMutation(
    (token, workspaceId, contactId: string) =>
      removeListMember(token, workspaceId, listId, contactId),
    {
      successMessage: "Contact removed from this list",
      errorMessage: "Could not remove contact",
    },
  );
}

export function useResendListConfirm(listId: string) {
  return useContactMutation(
    (token, workspaceId, contactId: string) =>
      resendListConfirm(token, workspaceId, listId, contactId),
    {
      successMessage: "Confirmation email sent",
      errorMessage: "Could not send the confirmation email",
    },
  );
}

export function usePreviewContactImport(listId: string) {
  const { token } = useSession();
  const { workspace } = useWorkspace();

  return useToastMutation({
    mutationFn: (file: File) =>
      previewContactImport(token, workspace.id, listId, file),
    errorMessage: "Could not read this file",
  });
}

export function useExecuteContactImport() {
  return useContactMutation(
    (
      token,
      workspaceId,
      { importId, input }: { importId: string; input: ExecuteImportInput },
    ) => executeContactImport(token, workspaceId, importId, input),
    { errorMessage: "Could not import contacts" },
  );
}
