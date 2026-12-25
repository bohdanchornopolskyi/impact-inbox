import { ServiceUnavailableException } from "@nestjs/common";
import { hkdfSync } from "node:crypto";

const MIN_SECRET_LENGTH = 32;

export type AppSecretPurpose = "send-provider-credentials" | "tracking-links";

/** Derives a 32-byte key from APP_SECRET. Each purpose gets its own key. */
export function deriveKey(purpose: AppSecretPurpose): Buffer {
  const secret = process.env.APP_SECRET?.trim() ?? "";

  if (secret.length < MIN_SECRET_LENGTH) {
    throw new ServiceUnavailableException(
      `Set APP_SECRET to at least ${MIN_SECRET_LENGTH} random characters to use this feature.`,
    );
  }

  return Buffer.from(hkdfSync("sha256", secret, "", purpose, 32));
}
