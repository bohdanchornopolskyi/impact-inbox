import { type CampaignsSelect } from "@repo/db";
import { type TemplateContentData } from "@repo/shared";

/** The campaign's own subject wins, even when it is blank. Returns `null` for a blank subject. */
export function campaignSubject(
  campaign: Pick<CampaignsSelect, "subject">,
  { settings }: Pick<TemplateContentData, "settings">,
): string | null {
  const subject = campaign.subject ?? settings.subject;
  return subject?.trim() ? subject : null;
}
