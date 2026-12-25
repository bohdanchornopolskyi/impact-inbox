import type { CampaignDetailData } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { buildCampaignUpdate, campaignFormValues } from "./campaign-form";

const campaign = {
  name: "Spring sale",
  templateId: "template",
  listId: "list",
  sendProviderId: null,
  subject: "Hello",
  fromName: null,
  fromEmail: null,
  replyTo: null,
  physicalAddress: null,
} as CampaignDetailData;

function update(overrides: Partial<ReturnType<typeof campaignFormValues>>) {
  return buildCampaignUpdate(campaign, {
    ...campaignFormValues(campaign),
    ...overrides,
  });
}

describe("buildCampaignUpdate", () => {
  it("returns null when nothing changed", () => {
    expect(update({ name: " Spring sale " })).toBeNull();
  });

  it("sends only changed fields and clears empty ones", () => {
    expect(update({ subject: "", fromName: " Acme " })).toEqual({
      subject: null,
      fromName: "Acme",
    });
  });

  it("sends the whole address when one part changes", () => {
    expect(update({ city: "Leeds" })).toEqual({
      physicalAddress: {
        streetLine1: "",
        streetLine2: "",
        city: "Leeds",
        state: "",
        postalCode: "",
        country: "",
      },
    });
  });
});
