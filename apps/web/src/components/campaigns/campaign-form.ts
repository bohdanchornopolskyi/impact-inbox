import {
  normalizePhysicalAddress,
  physicalAddressFromData,
  type CampaignDetailData,
  type CampaignFormValues,
  type UpdateCampaignInput,
} from "@repo/shared";
import {
  ADDRESS_KEYS,
  addressFieldsFrom,
} from "@/components/workspace/workspace-general-form";

export const CAMPAIGN_FORM_ID = "campaign-form";

const TEXT_KEYS = [
  "listId",
  "sendProviderId",
  "subject",
  "fromName",
  "fromEmail",
  "replyTo",
] as const satisfies readonly (keyof CampaignFormValues)[];

const FIELD_KEYS = ["name", "templateId", ...TEXT_KEYS, ...ADDRESS_KEYS] as const;

export function campaignFormValues(
  campaign: CampaignDetailData,
): CampaignFormValues {
  return {
    name: campaign.name,
    templateId: campaign.templateId,
    listId: campaign.listId ?? "",
    sendProviderId: campaign.sendProviderId ?? "",
    subject: campaign.subject ?? "",
    fromName: campaign.fromName ?? "",
    fromEmail: campaign.fromEmail ?? "",
    replyTo: campaign.replyTo ?? "",
    ...physicalAddressFromData(campaign.physicalAddress),
  };
}

export function savedCampaignValues(
  values: CampaignFormValues,
): CampaignFormValues {
  const saved = { ...values };
  for (const key of FIELD_KEYS) {
    saved[key] = values[key].trim();
  }
  return saved;
}

export function areCampaignValuesEqual(
  a: CampaignFormValues,
  b: CampaignFormValues,
) {
  return FIELD_KEYS.every((key) => a[key] === b[key]);
}

export function countDirtyCampaignFields(
  dirtyFields: Partial<Record<keyof CampaignFormValues, boolean>>,
) {
  return FIELD_KEYS.filter((key) => dirtyFields[key]).length;
}

/** Only the changed fields, or null when there is nothing to save. */
export function buildCampaignUpdate(
  campaign: CampaignDetailData,
  values: CampaignFormValues,
): UpdateCampaignInput | null {
  const next = savedCampaignValues(values);
  const saved = campaignFormValues(campaign);
  const input: UpdateCampaignInput = {};

  if (next.name !== saved.name) {
    input.name = next.name;
  }
  if (next.templateId !== saved.templateId) {
    input.templateId = next.templateId;
  }
  for (const key of TEXT_KEYS) {
    if (next[key] !== saved[key]) {
      input[key] = next[key] || null;
    }
  }
  if (ADDRESS_KEYS.some((key) => next[key] !== saved[key])) {
    input.physicalAddress = normalizePhysicalAddress(addressFieldsFrom(next));
  }

  return Object.keys(input).length > 0 ? input : null;
}
