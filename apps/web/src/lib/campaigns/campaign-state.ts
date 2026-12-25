import {
  checkEmailCompliance,
  formatPhysicalAddress,
  isPlaceholderAddress,
  type CampaignData,
  type CampaignStatus,
  type PhysicalAddressData,
  type RecipientCountsData,
  type SendProviderData,
  type TemplateData,
} from "@repo/shared";
import { formatDateTime } from "@/lib/format-date";

const SENDING_POLL_MS = 2000;

export function campaignPollInterval(
  status: CampaignStatus | undefined,
): number | false {
  return status === "sending" ? SENDING_POLL_MS : false;
}

export function hasStarted(status: CampaignStatus): boolean {
  return status === "sending" || status === "sent" || status === "failed";
}

export function campaignActions(
  status: CampaignStatus,
  { canManage, locked }: { canManage: boolean; locked: boolean },
) {
  const canEdit = canManage && !locked;
  return {
    edit: canEdit && status === "draft",
    // Stopping a send stays available after the trial ends.
    cancel: canManage && status === "scheduled",
    duplicate: canEdit,
  };
}

export function campaignDate(
  campaign: Pick<
    CampaignData,
    "status" | "scheduledAt" | "startedAt" | "sentAt" | "updatedAt"
  >,
): string {
  switch (campaign.status) {
    case "draft":
      return `Edited ${formatDateTime(campaign.updatedAt)}`;
    case "scheduled":
      return `Sends ${formatDateTime(campaign.scheduledAt)}`;
    case "sending":
      return `Started ${formatDateTime(campaign.startedAt)}`;
    case "sent":
      return `Sent ${formatDateTime(campaign.sentAt)}`;
    case "failed":
      return `Failed ${formatDateTime(campaign.sentAt ?? campaign.updatedAt)}`;
  }
}

export function sendProgress(counts: RecipientCountsData) {
  const done = counts.sent + counts.failed;
  return { done, total: done + counts.queued + counts.sending };
}

/** "unknown" covers data that is loading, failed to load, or needs a save first. */
export type ChecklistStatus = "done" | "missing" | "unknown";

export type ChecklistItem = {
  key: "template" | "subject" | "list" | "provider" | "address";
  label: string;
  status: ChecklistStatus;
};

export type ChecklistInput = {
  templateId: string;
  subject: string;
  listId: string | null;
  sendProviderId: string | null;
  physicalAddress: PhysicalAddressData;
  workspaceAddress: PhysicalAddressData;
  /** Active templates only. */
  templates: Pick<TemplateData, "id" | "content">[] | undefined;
  providers: Pick<SendProviderData, "id" | "isDefault">[] | undefined;
  eligibleCount: number | undefined;
};

function toStatus(isDone: boolean): ChecklistStatus {
  return isDone ? "done" : "missing";
}

export function campaignChecklist(input: ChecklistInput): ChecklistItem[] {
  const { templates, providers, listId, eligibleCount } = input;
  const template = templates?.find((item) => item.id === input.templateId);

  const address = formatPhysicalAddress(
    input.physicalAddress ?? input.workspaceAddress,
  );
  const hasAddress = Boolean(address) && !isPlaceholderAddress(address);
  const templateHasAddress =
    template &&
    checkEmailCompliance(template.content, null).postalAddress.status === "ok";

  return [
    {
      key: "template",
      label: "Choose an active template",
      status: templates ? toStatus(Boolean(template)) : "unknown",
    },
    {
      key: "subject",
      label: "Add a subject here or in the template",
      status:
        input.subject.trim() || template
          ? toStatus(
              Boolean(
                input.subject.trim() ||
                  template?.content.settings.subject?.trim(),
              ),
            )
          : "unknown",
    },
    {
      key: "list",
      label: "Choose a list with people who can receive email",
      status: !listId
        ? "missing"
        : eligibleCount === undefined
          ? "unknown"
          : toStatus(eligibleCount > 0),
    },
    {
      key: "provider",
      label: "Set up a send provider",
      status: providers
        ? toStatus(
            providers.some((provider) =>
              input.sendProviderId
                ? provider.id === input.sendProviderId
                : provider.isDefault,
            ),
          )
        : "unknown",
    },
    {
      key: "address",
      label: "Add a postal address",
      status:
        hasAddress || templateHasAddress
          ? "done"
          : templates
            ? "missing"
            : "unknown",
    },
  ];
}
