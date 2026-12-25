"use client";

import Link from "next/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/client";
import type { CampaignData } from "@repo/shared";
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { useWorkspace } from "@/contexts/workspace-context";
import { campaignDate } from "@/lib/campaigns/campaign-state";

export function CampaignsTable({ campaigns }: { campaigns: CampaignData[] }) {
  const { workspace } = useWorkspace();

  return (
    <Table>
      <TableHeader>
        <TableRow interactive={false} className="h-10">
          <TableHead>Name</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="hidden md:table-cell">Template</TableHead>
          <TableHead className="hidden md:table-cell">List</TableHead>
          <TableHead className="hidden sm:table-cell">Date</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {campaigns.map((campaign) => (
          <TableRow key={campaign.id}>
            <TableCell>
              <Link
                href={`/${workspace.slug}/campaigns/${campaign.id}`}
                className="font-medium text-text hover:underline"
              >
                {campaign.name}
              </Link>
            </TableCell>
            <TableCell>
              <CampaignStatusBadge status={campaign.status} />
            </TableCell>
            <TableCell className="hidden md:table-cell">
              {campaign.templateName}
            </TableCell>
            <TableCell className="hidden md:table-cell">
              {campaign.listName ?? "No list"}
            </TableCell>
            <TableCell className="hidden sm:table-cell">
              {campaignDate(campaign)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
