"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
} from "@repo/ui/client";
import {
  hasWorkspaceRoleAtLeast,
  type CampaignDetailData,
} from "@repo/shared";
import { WorkspacePageShell } from "@/components/app/workspace-page-chrome";
import { CampaignDraftEditor } from "@/components/campaigns/campaign-draft-editor";
import {
  CampaignHeader,
  CampaignsBackLink,
} from "@/components/campaigns/campaign-header";
import { CAMPAIGN_STATUS_LABELS } from "@/components/campaigns/campaign-status-badge";
import { CampaignSummary } from "@/components/campaigns/campaign-summary";
import { FeatureLock } from "@/components/contacts/feature-lock";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import { getApiErrorMessage, isApiErrorCode } from "@/lib/api-error";
import {
  useCampaign,
  useCancelCampaign,
  useDuplicateCampaign,
} from "@/lib/campaigns/campaign-hooks";
import { campaignActions } from "@/lib/campaigns/campaign-state";
import { isTemplateAccessMode } from "@/lib/org/template-access-mode";

export function CampaignDetailView({ campaignId }: { campaignId: string }) {
  const campaignQuery = useCampaign(campaignId);
  const campaign = campaignQuery.data;
  const status = campaign?.status;
  const containerRef = useRef<HTMLDivElement>(null);
  const previousStatusRef = useRef(status);

  useEffect(() => {
    const previousStatus = previousStatusRef.current;
    previousStatusRef.current = status;
    // The button that changed the status is gone, so focus would restart at the top.
    if (
      previousStatus &&
      previousStatus !== status &&
      document.activeElement === document.body
    ) {
      containerRef.current?.focus();
    }
  }, [status]);

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      className="flex min-h-0 flex-1 flex-col outline-none"
    >
      <p role="status" className="sr-only">
        {status ? `Campaign status: ${CAMPAIGN_STATUS_LABELS[status]}` : ""}
      </p>
      {campaign ? (
        <CampaignContent key={campaign.id} campaign={campaign} />
      ) : (
        <WorkspacePageShell className="flex flex-col gap-5">
          <CampaignsBackLink />
          {isApiErrorCode(campaignQuery.error, "NOT_FOUND") ? (
            <EmptyState
              title="Campaign not found"
              description="It may have been deleted."
            />
          ) : campaignQuery.isError ? (
            <ErrorState
              title="We couldn't load this campaign"
              description={getApiErrorMessage(campaignQuery.error)}
              onRetry={() => void campaignQuery.refetch()}
            />
          ) : (
            <Skeleton />
          )}
        </WorkspacePageShell>
      )}
    </div>
  );
}

function CampaignContent({ campaign }: { campaign: CampaignDetailData }) {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const { organizations } = useSession();
  const organization = organizations.find(
    (item) => item.id === workspace.organizationId,
  );
  const locked = organization ? isTemplateAccessMode(organization) : false;
  const canEdit = hasWorkspaceRoleAtLeast(workspace.role, ["admin", "owner"]);
  const actions = campaignActions(campaign.status, { canEdit, locked });
  const cancel = useCancelCampaign(campaign.id);
  const duplicate = useDuplicateCampaign();

  if (campaign.status === "draft" && !locked) {
    return <CampaignDraftEditor campaign={campaign} canEdit={actions.edit} />;
  }

  return (
    <WorkspacePageShell className="flex flex-col gap-5">
      <CampaignHeader
        campaign={campaign}
        actions={
          <>
            {actions.cancel ? (
              <Button
                variant="secondary"
                loading={cancel.isPending}
                onClick={() => cancel.mutate()}
              >
                Cancel schedule
              </Button>
            ) : null}
            {actions.duplicate ? (
              <Button
                variant="secondary"
                loading={duplicate.isPending}
                onClick={() =>
                  duplicate.mutate(campaign.id, {
                    onSuccess: (copy) =>
                      router.push(`/${workspace.slug}/campaigns/${copy.id}`),
                  })
                }
              >
                Duplicate
              </Button>
            ) : null}
          </>
        }
      />
      <FeatureLock
        locked={campaign.status === "draft"}
        orgId={workspace.organizationId}
        title="Campaigns are locked"
        description="Subscribe to edit and send this draft. Templates remain available in template access mode."
      >
        <div className="flex flex-col gap-5">
          <CampaignSummary campaign={campaign} />
        </div>
      </FeatureLock>
    </WorkspacePageShell>
  );
}
