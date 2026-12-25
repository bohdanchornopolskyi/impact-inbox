"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Alert,
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Search,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/client";
import {
  CAMPAIGN_STATUSES,
  hasWorkspaceRoleAtLeast,
  type CampaignStatus,
} from "@repo/shared";
import { WorkspacePageShell } from "@/components/app/workspace-page-chrome";
import {
  CAMPAIGN_STATUS_LABELS,
  CampaignStatusBadge,
} from "@/components/campaigns/campaign-status-badge";
import { CreateCampaignModal } from "@/components/campaigns/create-campaign-modal";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import { getApiErrorMessage } from "@/lib/api-error";
import { useCampaigns } from "@/lib/campaigns/campaign-hooks";
import { campaignDate } from "@/lib/campaigns/campaign-state";
import { isTemplateAccessMode } from "@/lib/org/template-access-mode";

const CAMPAIGN_LIMIT = 100;

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  ...CAMPAIGN_STATUSES.map((status) => ({
    value: status,
    label: CAMPAIGN_STATUS_LABELS[status],
  })),
];

export function CampaignsListView() {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const { organizations } = useSession();
  const organization = organizations.find(
    (item) => item.id === workspace.organizationId,
  );
  const locked = organization ? isTemplateAccessMode(organization) : false;
  const canCreate =
    hasWorkspaceRoleAtLeast(workspace.role, ["admin", "owner"]) && !locked;
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CampaignStatus | "">("");
  const [createOpen, setCreateOpen] = useState(false);
  const campaignsQuery = useCampaigns({
    search: search.trim() || undefined,
    status: status || undefined,
    limit: CAMPAIGN_LIMIT,
  });
  const campaigns = campaignsQuery.data;
  const isFiltered = Boolean(search.trim() || status);

  const newCampaignButton = canCreate ? (
    <Button variant="primary" onClick={() => setCreateOpen(true)}>
      New campaign
    </Button>
  ) : null;

  function renderResults() {
    if (!campaigns) {
      return campaignsQuery.isError ? (
        <ErrorState
          title="We couldn't load campaigns"
          description={getApiErrorMessage(campaignsQuery.error)}
          onRetry={() => void campaignsQuery.refetch()}
        />
      ) : (
        <Skeleton />
      );
    }

    if (campaigns.length === 0) {
      return isFiltered ? (
        <EmptyState
          title="No campaigns found"
          description="Try another search or status."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setSearch("");
                setStatus("");
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <EmptyState
          title="No campaigns yet"
          description={
            locked
              ? "Campaigns you send show here."
              : "Pick a template and a list to send your first campaign."
          }
          action={newCampaignButton}
        />
      );
    }

    return (
      <>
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
        {campaigns.length >= CAMPAIGN_LIMIT ? (
          <p className="mt-3 text-xs text-text-3">
            Showing the first {CAMPAIGN_LIMIT} campaigns. Search to find others.
          </p>
        ) : null}
      </>
    );
  }

  return (
    <WorkspacePageShell>
      <PageHeader
        className="mb-5"
        title="Campaigns"
        description="Send a template to a contact list."
        actions={newCampaignButton}
      />

      {locked ? (
        <Alert
          className="mb-4"
          title="Creating and sending campaigns is locked"
          action={{
            label: "View organization settings",
            onClick: () =>
              router.push(`/org/${workspace.organizationId}/settings`),
          }}
        >
          Subscribe to create, edit and send campaigns. You can still read past
          campaigns and their results.
        </Alert>
      ) : null}

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="w-full max-w-xs">
          <Search
            placeholder="Search campaigns"
            aria-label="Search campaigns"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="w-44">
          <Select
            aria-label="Filter by status"
            value={status}
            options={STATUS_OPTIONS}
            onChange={(event) =>
              setStatus(event.target.value as CampaignStatus | "")
            }
          />
        </div>
      </div>

      <div aria-busy={campaignsQuery.isFetching}>{renderResults()}</div>

      {createOpen ? (
        <CreateCampaignModal onClose={() => setCreateOpen(false)} />
      ) : null}
    </WorkspacePageShell>
  );
}
