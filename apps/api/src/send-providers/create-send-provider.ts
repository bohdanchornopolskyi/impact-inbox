import type { ProviderCredentials } from "src/send-providers/credentials";
import { MailchimpProvider } from "src/send-providers/mailchimp-provider";
import { ResendProvider } from "src/send-providers/resend-provider";
import type { SendProvider } from "src/send-providers/send-provider";
import { SmtpProvider } from "src/send-providers/smtp-provider";

export function createSendProvider({
  type,
  credentials,
}: ProviderCredentials): SendProvider {
  switch (type) {
    case "resend":
      return new ResendProvider(credentials);
    case "mailchimp":
      return new MailchimpProvider(credentials);
    case "smtp":
      return new SmtpProvider(credentials);
  }
}
