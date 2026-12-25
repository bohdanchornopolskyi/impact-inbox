import {
  createSendProviderSchema,
  updateSendProviderSchema,
  type CreateSendProviderInput,
  type SendProviderData,
  type SendProviderType,
  type UpdateSendProviderInput,
} from "@repo/shared";
import { getApiBaseUrl } from "@/lib/api-client";

export const SEND_PROVIDER_LABELS: Record<SendProviderType, string> = {
  resend: "Resend",
  mailchimp: "Mailchimp Transactional",
  smtp: "SMTP",
};

/** What each service calls its webhook secret, and where to find it. */
export const WEBHOOK_LABELS = {
  resend: {
    secret: "Webhook signing secret (optional)",
    setup:
      "In Resend, add a webhook with this URL and select the delivered, opened, clicked, bounced, suppressed and complained events.",
  },
  mailchimp: {
    secret: "Webhook key (optional)",
    setup:
      "In Mailchimp Transactional, add a webhook with this exact URL and select the delivered, opened, clicked, bounced and marked as spam events.",
  },
};

export function webhookUrl(type: keyof typeof WEBHOOK_LABELS): string {
  return `${getApiBaseUrl()}/webhooks/${type}`;
}

export type SendProviderFormValues = {
  type: SendProviderType;
  name: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  apiKey: string;
  webhookSecret: string;
  host: string;
  port: string;
  secure: boolean;
  signIn: boolean;
  username: string;
  password: string;
};

const FIELD_ERRORS = {
  name: "Enter a name",
  fromName: "Enter a sender name",
  fromEmail: "Enter a valid email address",
  replyTo: "Enter a valid email address or leave this empty",
  apiKey: "Enter the API key",
  webhookSecret: "Enter a valid webhook secret or leave this empty",
  host: "Enter the SMTP host",
  port: "Enter a port from 1 to 65535",
  username: "Enter the username",
  password: "Enter the password",
};

export type SendProviderFormErrors = Partial<
  Record<keyof typeof FIELD_ERRORS, string>
>;

export function sendProviderFormValues(
  provider: SendProviderData | null,
): SendProviderFormValues {
  return {
    type: provider?.type ?? "resend",
    name: provider?.name ?? "",
    fromName: provider?.fromName ?? "",
    fromEmail: provider?.fromEmail ?? "",
    replyTo: provider?.replyTo ?? "",
    apiKey: "",
    webhookSecret: "",
    host: provider?.smtp?.host ?? "",
    port: String(provider?.smtp?.port ?? 587),
    secure: provider?.smtp?.secure ?? false,
    signIn: provider?.type === "smtp" ? Boolean(provider.credentialHint) : true,
    username: "",
    password: "",
  };
}

/** True when the API could not read the saved credentials. */
export function needsCredentials(provider: SendProviderData): boolean {
  return provider.type === "smtp" ? !provider.smtp : !provider.credentialHint;
}

function credentialInput(
  values: SendProviderFormValues,
  provider: SendProviderData | null,
): object {
  const hasSaved = Boolean(provider?.credentialHint);
  // A saved secret left blank is omitted, which tells the API to keep it.
  const secret = (value: string) => (hasSaved && !value ? undefined : value);

  if (values.type !== "smtp") {
    const webhookSecret = values.webhookSecret.trim() || undefined;
    return {
      apiKey: secret(values.apiKey.trim()),
      [values.type === "resend" ? "webhookSecret" : "webhookKey"]:
        webhookSecret,
    };
  }

  const server = {
    host: values.host.trim(),
    port: Number(values.port),
    secure: values.secure,
  };
  if (values.signIn) {
    return {
      ...server,
      username: secret(values.username.trim()),
      password: secret(values.password),
    };
  }
  return provider ? { ...server, username: null, password: null } : server;
}

function mustRetypePassword(
  values: SendProviderFormValues,
  provider: SendProviderData | null,
): boolean {
  const smtp = provider?.smtp;
  return Boolean(
    smtp &&
    provider.credentialHint &&
    values.signIn &&
    !values.password &&
    (values.host.trim() !== smtp.host ||
      Number(values.port) !== smtp.port ||
      values.secure !== smtp.secure),
  );
}

type FormResult<T> = { input: T } | { errors: SendProviderFormErrors };

function parseForm<T>(
  schema: {
    safeParse: (
      value: unknown,
    ) =>
      | { success: true; data: T }
      | { success: false; error: { issues: { path: (string | number)[] }[] } };
  },
  values: SendProviderFormValues,
  provider: SendProviderData | null,
): FormResult<T> {
  const result = schema.safeParse({
    type: values.type,
    name: values.name.trim(),
    fromName: values.fromName.trim(),
    fromEmail: values.fromEmail.trim(),
    replyTo: values.replyTo.trim() || null,
    credentials: credentialInput(values, provider),
  });
  const errors: SendProviderFormErrors = {};

  if (!result.success) {
    for (const { path } of result.error.issues) {
      const name = path.at(-1);
      const field = (
        name === "webhookKey" ? "webhookSecret" : name
      ) as keyof typeof FIELD_ERRORS;
      errors[field] = FIELD_ERRORS[field];
    }
  }
  if (
    values.type === "resend" &&
    values.webhookSecret.trim() &&
    !values.webhookSecret.trim().startsWith("whsec_")
  ) {
    errors.webhookSecret = "Enter the signing secret that starts with whsec_";
  }
  if (mustRetypePassword(values, provider)) {
    errors.password = "Enter the password again, because the server changed";
  }

  return result.success && Object.keys(errors).length === 0
    ? { input: result.data }
    : { errors };
}

export function buildCreateInput(
  values: SendProviderFormValues,
): FormResult<CreateSendProviderInput> {
  return parseForm(createSendProviderSchema, values, null);
}

export function buildUpdateInput(
  values: SendProviderFormValues,
  provider: SendProviderData,
): FormResult<UpdateSendProviderInput> {
  return parseForm(updateSendProviderSchema, values, provider);
}
