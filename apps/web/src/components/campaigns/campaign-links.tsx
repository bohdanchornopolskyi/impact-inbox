import Link from "next/link";
import type { CampaignData } from "@repo/shared";
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { useWorkspace } from "@/contexts/workspace-context";
import { campaignDate } from "@/lib/campaigns/campaign-state";

export function CampaignLinks({ campaigns }: { campaigns: CampaignData[] }) {
  const { workspace } = useWorkspace();

  return (
    <ul className="flex flex-col gap-3">
      {campaigns.map((campaign) => (
        <li
          key={campaign.id}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
        >
          <Link
            href={`/${workspace.slug}/campaigns/${campaign.id}`}
            className="font-medium text-text hover:underline"
          >
            {campaign.name}
          </Link>
          <CampaignStatusBadge status={campaign.status} />
          <span className="text-text-3 sm:ml-auto">
            {campaignDate(campaign)}
          </span>
        </li>
      ))}
    </ul>
  );
}
