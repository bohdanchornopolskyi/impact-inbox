import {
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { z } from "zod";
import {
  mailchimpCredentialsSchema,
  resendCredentialsSchema,
  smtpCredentialsSchema,
  type SendProviderType,
  type UpdateSendProviderInput,
} from "@repo/shared";
import { deriveKey } from "src/common/app-secret";
import { formatZodIssues } from "src/common/format-zod-issues";

const CIPHER = "aes-256-gcm";
const FORMAT_VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

const providerCredentialsSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("resend"),
    credentials: resendCredentialsSchema,
  }),
  z.object({
    type: z.literal("mailchimp"),
    credentials: mailchimpCredentialsSchema,
  }),
  z.object({ type: z.literal("smtp"), credentials: smtpCredentialsSchema }),
]);

export type ProviderCredentials = z.infer<typeof providerCredentialsSchema>;

/** Encrypts credentials so they can only be read back for the same provider id. */
export function encryptCredentials(
  providerId: string,
  credentials: ProviderCredentials["credentials"],
): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(
    CIPHER,
    deriveKey("send-provider-credentials"),
    iv,
    { authTagLength: TAG_BYTES },
  );
  cipher.setAAD(Buffer.from(providerId));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(credentials), "utf8"),
    cipher.final(),
  ]);

  return [
    FORMAT_VERSION,
    ...[iv, cipher.getAuthTag(), ciphertext].map((part) =>
      part.toString("base64url"),
    ),
  ].join(".");
}

type StoredProvider = {
  id: string;
  type: SendProviderType;
  encryptedCredentials: string;
};

export function decryptCredentials({
  id,
  type,
  encryptedCredentials,
}: StoredProvider): ProviderCredentials {
  const key = deriveKey("send-provider-credentials");
  const [version, iv = "", tag = "", ciphertext = ""] =
    encryptedCredentials.split(".");

  if (version !== FORMAT_VERSION) {
    throw new Error("Unknown credential format");
  }

  const decipher = createDecipheriv(CIPHER, key, Buffer.from(iv, "base64url"), {
    authTagLength: TAG_BYTES,
  });
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  const json = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");

  return providerCredentialsSchema.parse({
    type,
    credentials: JSON.parse(json) as unknown,
  });
}

/** Returns null when the saved credentials are damaged or APP_SECRET has changed. */
export function readCredentials(
  provider: StoredProvider,
): ProviderCredentials | null {
  try {
    return decryptCredentials(provider);
  } catch (error) {
    if (error instanceof ServiceUnavailableException) {
      throw error;
    }
    return null;
  }
}

/** Applies a credential update: omitted keeps the saved value, null clears it. */
export function mergeCredentials(
  stored: ProviderCredentials | null,
  { type, credentials: changes = {} }: UpdateSendProviderInput,
): ProviderCredentials {
  const saved: Record<string, unknown> = { ...stored?.credentials };
  const patch: Record<string, unknown> = changes;

  // Without this, an admin could send the hidden password to a server they run.
  const serverChanged = ["host", "port", "secure"].some(
    (field) => patch[field] !== undefined && patch[field] !== saved[field],
  );
  if (serverChanged && saved.password && patch.password === undefined) {
    throw new BadRequestException(
      "Enter the SMTP password again to change the host, port or security setting.",
    );
  }

  const merged = Object.fromEntries(
    Object.entries({
      ...saved,
      ...Object.fromEntries(
        Object.entries(patch).filter(([, value]) => value !== undefined),
      ),
    }).filter(([, value]) => value !== null),
  );
  const result = providerCredentialsSchema.safeParse({
    type,
    credentials: merged,
  });

  if (!result.success) {
    throw new BadRequestException({
      message: "Invalid credentials",
      details: formatZodIssues(result.error.issues),
    });
  }

  return result.data;
}

/** Shows the last four characters, and none of a secret short enough to guess. */
export function maskSecret(secret: string): string {
  return secret.length >= 12 ? `…${secret.slice(-4)}` : "…";
}
