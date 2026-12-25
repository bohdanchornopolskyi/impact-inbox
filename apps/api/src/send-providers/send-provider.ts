export type DeliverInput = {
  from: { name: string; email: string };
  replyTo: string | null;
  to: string;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
  idempotencyKey: string;
};

export type DeliverResult = {
  providerMessageId: string;
};

export interface SendProvider {
  deliver(input: DeliverInput): Promise<DeliverResult>;
}
