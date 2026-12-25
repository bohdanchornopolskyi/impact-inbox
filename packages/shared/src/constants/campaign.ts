const SEND_PROVIDER_TYPES = ["resend", "mailchimp", "smtp"] as const;

const CAMPAIGN_STATUSES = [
  "draft",
  "scheduled",
  "sending",
  "sent",
  "failed",
] as const;

const RECIPIENT_SEND_STATUSES = ["queued", "sending", "sent", "failed"] as const;

const EMAIL_EVENT_TYPES = [
  "delivered",
  "opened",
  "clicked",
  "bounced",
  "complained",
] as const;

const EMAIL_EVENT_SOURCES = ["platform", "provider"] as const;

const BOUNCE_TYPES = ["hard", "soft"] as const;

export {
  SEND_PROVIDER_TYPES,
  CAMPAIGN_STATUSES,
  RECIPIENT_SEND_STATUSES,
  EMAIL_EVENT_TYPES,
  EMAIL_EVENT_SOURCES,
  BOUNCE_TYPES,
};
