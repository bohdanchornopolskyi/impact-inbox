import {
  Alert,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  Progress,
} from "@repo/ui/client";
import {
  formatPhysicalAddress,
  type CampaignDetailData,
} from "@repo/shared";
import { EngagementResults } from "@/components/analytics/engagement-results";
import { DetailRows } from "@/components/ui/detail-rows";
import { useCampaignAnalytics } from "@/lib/analytics/analytics-hooks";
import { formatWithTimeZone } from "@/lib/campaigns/campaign-schedule";
import { hasStarted, sendProgress } from "@/lib/campaigns/campaign-state";
import { formatCount } from "@/lib/format-count";

function SendProgress({ campaign }: { campaign: CampaignDetailData }) {
  const { done, total } = sendProgress(campaign.recipientCounts);

  if (total === 0) {
    return <p className="text-sm text-text-2">Preparing recipients…</p>;
  }

  return (
    <Progress
      label="Sending progress"
      valueLabel={`${formatCount(done)} of ${formatCount(total)}`}
      value={done}
      max={total}
    />
  );
}

function FailureAlert({ campaign }: { campaign: CampaignDetailData }) {
  if (!campaign.failureReason) {
    return null;
  }
  const failed = campaign.status === "failed";

  return (
    <Alert
      tone={failed ? "danger" : "warning"}
      title={failed ? "This campaign failed" : "Some emails were not sent"}
    >
      {campaign.failureReason}
    </Alert>
  );
}

function CampaignResults({ campaign }: { campaign: CampaignDetailData }) {
  return <EngagementResults query={useCampaignAnalytics(campaign)} />;
}

function summaryRows(campaign: CampaignDetailData) {
  const from = [
    campaign.fromName,
    campaign.fromEmail ? `<${campaign.fromEmail}>` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return [
    ["Scheduled for", campaign.scheduledAt && formatWithTimeZone(campaign.scheduledAt)],
    ["Started", campaign.startedAt && formatWithTimeZone(campaign.startedAt)],
    ["Finished", campaign.sentAt && formatWithTimeZone(campaign.sentAt)],
    ["Template", campaign.templateName],
    ["Subject", campaign.subject ?? "From the template"],
    ["List", campaign.listName ?? "No list"],
    ["Send provider", campaign.sendProviderName ?? "Workspace default"],
    ["From", from || "From the send provider"],
    ["Reply to", campaign.replyTo],
    [
      "Postal address",
      formatPhysicalAddress(campaign.physicalAddress).replaceAll("\n", ", ") ||
        "Workspace address",
    ],
  ].filter((row): row is [string, string] => Boolean(row[1]));
}

export function CampaignSummary({ campaign }: { campaign: CampaignDetailData }) {
  return (
    <>
      {campaign.status === "sending" ? (
        <Card>
          <CardBody>
            <SendProgress campaign={campaign} />
          </CardBody>
        </Card>
      ) : null}
      {campaign.status === "sent" || campaign.status === "failed" ? (
        <FailureAlert campaign={campaign} />
      ) : null}
      {hasStarted(campaign.status) ? (
        <CampaignResults campaign={campaign} />
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Summary</CardTitle>
        </CardHeader>
        <CardBody>
          <DetailRows rows={summaryRows(campaign)} />
        </CardBody>
      </Card>
    </>
  );
}
