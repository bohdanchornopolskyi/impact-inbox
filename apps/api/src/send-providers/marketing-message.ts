import { type ContactsSelect } from "@repo/db";
import { type MergeTagValues } from "@repo/shared";
import { getApiOrigin, getWebOrigin } from "src/common/origins";
import { type ProviderForSending } from "src/send-providers/send-providers.service";

export type SenderOverrides = {
  fromName?: string | null;
  fromEmail?: string | null;
  replyTo?: string | null;
};

export function contactMergeValues({
  attributes,
  firstName,
  lastName,
  email,
}: ContactsSelect): MergeTagValues {
  return { ...attributes, firstName, lastName, email };
}

export function unsubscribeLinks(token: string) {
  return {
    unsubscribeUrl: `${getWebOrigin()}/u/${token}`,
    unsubscribeHeaders: {
      "List-Unsubscribe": `<${getApiOrigin()}/api/unsubscribe/one-click/${token}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

/** Null or omitted falls back to the provider's own sender. */
export function overrideSender(
  sender: ProviderForSending,
  { fromName, fromEmail, replyTo }: SenderOverrides,
): ProviderForSending {
  return {
    ...sender,
    from: {
      name: fromName ?? sender.from.name,
      email: fromEmail ?? sender.from.email,
    },
    replyTo: replyTo ?? sender.replyTo,
  };
}
