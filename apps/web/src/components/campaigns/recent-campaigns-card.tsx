"use client";

import Link from "next/link";
import {
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Skeleton,
} from "@repo/ui/client";
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { useWorkspace } from "@/contexts/workspace-context";
import { useCampaigns } from "@/lib/campaigns/campaign-hooks";
import { campaignDate } from "@/lib/campaigns/campaign-state";

const RECENT_COUNT = 5;

export function RecentCampaignsCard() {
  const { workspace } = useWorkspace();
  const campaignsQuery = useCampaigns({ limit: RECENT_COUNT });
  const campaigns = campaignsQuery.data;
  const basePath = `/${workspace.slug}/campaigns`;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent campaigns</CardTitle>
        {campaigns?.length === 0 ? (
          <CardDescription>
            Campaigns you create in this workspace show here.
          </CardDescription>
        ) : null}
      </CardHeader>
      <CardBody>
        {campaigns ? (
          campaigns.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {campaigns.map((campaign) => (
                <li
                  key={campaign.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
                >
                  <Link
                    href={`${basePath}/${campaign.id}`}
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
          ) : null
        ) : campaignsQuery.isError ? (
          <ErrorState
            title="We couldn't load campaigns"
            onRetry={() => void campaignsQuery.refetch()}
          />
        ) : (
          <Skeleton />
        )}
        <Link
          href={basePath}
          className="inline-flex w-fit text-sm font-medium text-text underline-offset-4 hover:underline"
        >
          Open campaigns
        </Link>
      </CardBody>
    </Card>
  );
}
