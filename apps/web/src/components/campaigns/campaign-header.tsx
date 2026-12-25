"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@repo/ui/client";
import type { CampaignDetailData } from "@repo/shared";
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { useWorkspace } from "@/contexts/workspace-context";

export function CampaignsBackLink() {
  const { workspace } = useWorkspace();
  return (
    <Link
      href={`/${workspace.slug}/campaigns`}
      className="w-fit text-sm text-text-2 hover:underline"
    >
      ← All campaigns
    </Link>
  );
}

export function CampaignHeader({
  campaign,
  actions,
}: {
  campaign: CampaignDetailData;
  actions?: ReactNode;
}) {
  return (
    <>
      <CampaignsBackLink />
      <PageHeader
        className="flex-wrap"
        title={campaign.name}
        description={<CampaignStatusBadge status={campaign.status} />}
        actions={<div className="flex items-center gap-2">{actions}</div>}
      />
    </>
  );
}
