import type { SendProvidersSelect } from "@repo/db";
import type { SendProviderData } from "@repo/shared";
import {
  maskSecret,
  readCredentials,
  type ProviderCredentials,
} from "src/send-providers/credentials";

function describeCredentials(
  stored: ProviderCredentials | null,
): Pick<SendProviderData, "credentialHint" | "webhookConfigured" | "smtp"> {
  switch (stored?.type) {
    case undefined:
      return { credentialHint: null, webhookConfigured: false, smtp: null };
    case "resend":
      return {
        credentialHint: maskSecret(stored.credentials.apiKey),
        webhookConfigured: Boolean(stored.credentials.webhookSecret),
        smtp: null,
      };
    case "mailchimp":
      return {
        credentialHint: maskSecret(stored.credentials.apiKey),
        webhookConfigured: Boolean(stored.credentials.webhookKey),
        smtp: null,
      };
    case "smtp": {
      const { host, port, secure, username } = stored.credentials;
      return {
        // Some SMTP services use the API token as the username too.
        credentialHint: username ? maskSecret(username) : null,
        webhookConfigured: false,
        smtp: { host, port, secure },
      };
    }
  }
}

export function toSendProviderData(row: SendProvidersSelect): SendProviderData {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    type: row.type,
    fromName: row.fromName,
    fromEmail: row.fromEmail,
    replyTo: row.replyTo,
    isDefault: row.isDefault,
    ...describeCredentials(readCredentials(row)),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
