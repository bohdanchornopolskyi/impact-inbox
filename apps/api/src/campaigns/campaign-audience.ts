import { and, eq, isNull } from "drizzle-orm";
import { contacts, listMembers } from "@repo/db";

/** Expects `list_members` and `contacts` to be joined in the query. */
export const isEligible = and(
  eq(listMembers.contactId, contacts.id),
  eq(listMembers.status, "subscribed"),
  isNull(contacts.globalUnsubscribedAt),
  isNull(contacts.suppressedAt),
)!;
