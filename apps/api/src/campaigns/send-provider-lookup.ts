import { type SendProvider } from "src/send-providers/send-provider";

export interface SendProviderLookup {
  /** `null` means the workspace default. */
  getForSending(
    workspaceId: string,
    sendProviderId: string | null,
  ): Promise<{
    sendProviderId: string;
    provider: SendProvider;
    from: { name: string; email: string };
    replyTo: string | null;
  }>;
}

export const SEND_PROVIDER_LOOKUP = Symbol("SEND_PROVIDER_LOOKUP");
