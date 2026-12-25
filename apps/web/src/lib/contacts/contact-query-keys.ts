import type { ListContactsQuery } from "@repo/shared";
import type { ListMembersQuery } from "@/lib/api/contacts-api";

export const contactQueryKeys = {
  contacts: (
    workspaceId: string,
    query: ListContactsQuery,
    token: string | null,
  ) => ["contacts", workspaceId, query, token] as const,
  contact: (workspaceId: string, contactId: string, token: string | null) =>
    ["contact", workspaceId, contactId, token] as const,
  attributeKeys: (workspaceId: string, token: string | null) =>
    ["contact-attribute-keys", workspaceId, token] as const,
  lists: (workspaceId: string, token: string | null) =>
    ["contact-lists", workspaceId, token] as const,
  list: (workspaceId: string, listId: string, token: string | null) =>
    ["contact-list", workspaceId, listId, token] as const,
  listMembers: (
    workspaceId: string,
    listId: string,
    query: ListMembersQuery,
    token: string | null,
  ) => ["list-members", workspaceId, listId, query, token] as const,
  importJob: (
    workspaceId: string,
    importId: string | null,
    token: string | null,
  ) => ["contact-import", workspaceId, importId, token] as const,
};

/** Contacts, lists and memberships show each other's data, so a change to one makes all of them stale. */
export function contactDataKeys(workspaceId: string) {
  return [
    "contacts",
    "contact",
    "contact-attribute-keys",
    "contact-lists",
    "contact-list",
    "list-members",
  ].map((name) => [name, workspaceId]);
}
