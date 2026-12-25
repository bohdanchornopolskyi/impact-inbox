import {
  Alert,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  MetricTile,
  Progress,
} from "@repo/ui/client";
import {
  formatPhysicalAddress,
  type CampaignDetailData,
} from "@repo/shared";
import { sendProgress } from "@/lib/campaigns/campaign-state";
import { formatWithTimeZone } from "@/lib/campaigns/campaign-schedule";

function SendProgress({ campaign }: { campaign: CampaignDetailData }) {
  const { done, total } = sendProgress(campaign.recipientCounts);

  if (total === 0) {
    return <p className="text-sm text-text-2">Preparing recipients…</p>;
  }

  return (
    <Progress
      label="Sending progress"
      valueLabel={`${done.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`}
      value={done}
      max={total}
    />
  );
}

function SendResult({ campaign }: { campaign: CampaignDetailData }) {
  const { sent, failed } = campaign.recipientCounts;
  const { done, total } = sendProgress(campaign.recipientCounts);

  return (
    <>
      {campaign.failureReason ? (
        <Alert
          tone={campaign.status === "failed" ? "danger" : "warning"}
          title={
            campaign.status === "failed"
              ? "This campaign failed"
              : "Some emails were not sent"
          }
        >
          {campaign.failureReason}
        </Alert>
      ) : null}
      {total > 0 ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricTile label="Sent" value={sent.toLocaleString("en-US")} />
          <MetricTile label="Failed" value={failed.toLocaleString("en-US")} />
          {total > done ? (
            <MetricTile
              label="Not sent"
              value={(total - done).toLocaleString("en-US")}
            />
          ) : null}
        </div>
      ) : null}
    </>
  );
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
        <SendResult campaign={campaign} />
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Summary</CardTitle>
        </CardHeader>
        <CardBody>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
            {summaryRows(campaign).map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-text-3">{label}</dt>
                <dd className="min-w-0 break-words text-text">{value}</dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </Card>
    </>
  );
}
