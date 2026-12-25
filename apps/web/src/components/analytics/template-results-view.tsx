"use client";

import {
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  ErrorState,
  PageHeader,
  Skeleton,
} from "@repo/ui/client";
import { EngagementResults } from "@/components/analytics/engagement-results";
import { BackLink } from "@/components/app/back-link";
import { WorkspacePageShell } from "@/components/app/workspace-page-chrome";
import { CampaignLinks } from "@/components/campaigns/campaign-links";
import { QueryFallback } from "@/components/ui/query-fallback";
import { useTemplateAnalytics } from "@/lib/analytics/analytics-hooks";
import { useCampaigns } from "@/lib/campaigns/campaign-hooks";
import { useTemplate } from "@/lib/templates/template-hooks";

const CAMPAIGN_LIMIT = 100;

export function TemplateResultsView({ templateId }: { templateId: string }) {
  const templateQuery = useTemplate(templateId);
  const analyticsQuery = useTemplateAnalytics(templateId);
  const template = templateQuery.data;

  return (
    <WorkspacePageShell className="flex flex-col gap-5">
      <BackLink path="/templates">All templates</BackLink>
      {template ? (
        <>
          <PageHeader
            className="flex-wrap"
            title={template.name}
            description="Totals from every campaign that used this template."
          />
          <EngagementResults query={analyticsQuery} />
          <TemplateCampaigns templateId={templateId} />
        </>
      ) : (
        <QueryFallback
          query={templateQuery}
          errorTitle="We couldn't load this template"
          notFoundTitle="Template not found"
        />
      )}
    </WorkspacePageShell>
  );
}

function TemplateCampaigns({ templateId }: { templateId: string }) {
  const campaignsQuery = useCampaigns({ templateId, limit: CAMPAIGN_LIMIT });
  const campaigns = campaignsQuery.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Campaigns</CardTitle>
      </CardHeader>
      <CardBody>
        {campaigns ? (
          campaigns.length > 0 ? (
            <CampaignLinks campaigns={campaigns} />
          ) : (
            <p className="text-sm text-text-2">
              No campaign uses this template yet.
            </p>
          )
        ) : campaignsQuery.isError ? (
          <ErrorState
            title="We couldn't load campaigns"
            onRetry={() => void campaignsQuery.refetch()}
          />
        ) : (
          <Skeleton />
        )}
        {campaigns && campaigns.length >= CAMPAIGN_LIMIT ? (
          <p className="text-xs text-text-3">
            Showing the newest {CAMPAIGN_LIMIT} campaigns.
          </p>
        ) : null}
      </CardBody>
    </Card>
  );
}
