import {
  WORKSPACE_ROLES,
  LIST_MEMBERSHIP_STATUSES,
  CONTACT_IMPORT_STATUSES,
  SEND_PROVIDER_TYPES,
  CAMPAIGN_STATUSES,
  RECIPIENT_SEND_STATUSES,
  EMAIL_EVENT_TYPES,
  EMAIL_EVENT_SOURCES,
  BOUNCE_TYPES,
} from "./constants";

export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];
export type ListMembershipStatus = (typeof LIST_MEMBERSHIP_STATUSES)[number];
export type ContactImportStatus = (typeof CONTACT_IMPORT_STATUSES)[number];
export type SendProviderType = (typeof SEND_PROVIDER_TYPES)[number];
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export type RecipientSendStatus = (typeof RECIPIENT_SEND_STATUSES)[number];
export type EmailEventType = (typeof EMAIL_EVENT_TYPES)[number];
export type EmailEventSource = (typeof EMAIL_EVENT_SOURCES)[number];
export type BounceType = (typeof BOUNCE_TYPES)[number];
