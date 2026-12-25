"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import {
  hasWorkspaceRoleAtLeast,
  type WorkspaceOverviewData,
} from "@repo/shared";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  HorizontalBarChart,
  MetricTile,
} from "@repo/ui/client";
import { RecentCampaignsCard } from "@/components/campaigns/recent-campaigns-card";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import { isTemplateAccessMode } from "@/lib/org/template-access-mode";
import { nextSteps, type NextStep } from "@/lib/overview/next-steps";
import { useWorkspaceOverview } from "@/lib/overview/overview-hooks";
import { useSendProviders } from "@/lib/send-providers/send-provider-hooks";

const numberFormat = new Intl.NumberFormat("en-US");

export function WorkspaceOverview() {
  const { workspace } = useWorkspace();
  const { organizations } = useSession();
  const overviewQuery = useWorkspaceOverview();
  const providersQuery = useSendProviders();
  const overview = overviewQuery.data;
  const basePath = `/${workspace.slug}`;

  if (!overview && overviewQuery.isError) {
    return (
      <>
        <ErrorState
          title="We couldn't load the overview"
          description="Your data is unaffected. Try again in a moment."
          onRetry={() => void overviewQuery.refetch()}
        />
        <RecentCampaignsCard />
      </>
    );
  }

  const organization = organizations.find(
    (item) => item.id === workspace.organizationId,
  );
  const canManage = hasWorkspaceRoleAtLeast(workspace.role, ["admin", "owner"]);
  // Without a plan or trial, only templates can be added.
  const locked = organization ? isTemplateAccessMode(organization) : false;
  const steps =
    overview && canManage && !locked
      ? nextSteps({
          overview,
          providers: providersQuery.data,
          address: workspace.physicalAddress,
        })
      : [];
  const isEmpty =
    overview !== undefined &&
    overview.contacts.total +
      overview.lists.total +
      overview.templates +
      overview.campaigns ===
      0;

  if (isEmpty && (!canManage || locked)) {
    return (
      <EmptyState
        title="Nothing here yet"
        description="Contacts, templates and campaigns show here once they are added."
        action={
          canManage ? (
            <Link
              href={`${basePath}/templates`}
              className="inline-flex min-h-11 items-center text-sm font-medium text-text underline-offset-4 hover:underline"
            >
              Open templates
            </Link>
          ) : undefined
        }
      />
    );
  }

  return (
    <>
      {isEmpty ? null : (
        <OverviewTiles overview={overview} basePath={basePath} />
      )}
      {steps.length > 0 ? (
        <NextStepsCard steps={steps} basePath={basePath} />
      ) : null}
      {overview?.campaigns === 0 ? null : <RecentCampaignsCard />}
      <AudienceCharts overview={overview} />
    </>
  );
}

function OverviewTiles({
  overview,
  basePath,
}: {
  overview: WorkspaceOverviewData | undefined;
  basePath: string;
}) {
  const tiles = [
    { label: "Contacts", path: "/contacts", value: overview?.contacts.total },
    { label: "Lists", path: "/contacts/lists", value: overview?.lists.total },
    { label: "Templates", path: "/templates", value: overview?.templates },
    { label: "Campaigns", path: "/campaigns", value: overview?.campaigns },
  ];

  return (
    <div
      className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      aria-busy={!overview}
    >
      {tiles.map(({ label, path, value }) => (
        <Link
          key={label}
          href={`${basePath}${path}`}
          className="block rounded-lg no-underline"
        >
          <MetricTile
            label={label}
            value={value === undefined ? "—" : numberFormat.format(value)}
          />
        </Link>
      ))}
    </div>
  );
}

function NextStepsCard({
  steps,
  basePath,
}: {
  steps: NextStep[];
  basePath: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Next steps</CardTitle>
        <CardDescription>
          What is left to set up before you can send.
        </CardDescription>
      </CardHeader>
      <ul className="flex flex-col px-3 pt-2 pb-3">
        {steps.map(({ label, description, path }) => (
          <li key={label}>
            <Link
              href={`${basePath}${path}`}
              className="flex min-h-11 items-center gap-3 rounded-sm px-3 py-2 no-underline transition-[background-color] duration-150 ease-out hover:bg-surface-sunken"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-medium text-text">{label}</span>
                <span className="text-sm text-text-2">{description}</span>
              </span>
              <ChevronRight
                className="size-icon-md shrink-0 text-text-3"
                strokeWidth={1.5}
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function AudienceCharts({
  overview,
}: {
  overview: WorkspaceOverviewData | undefined;
}) {
  if (overview?.contacts.total === 0) {
    return null;
  }

  const contacts = overview?.contacts;
  const status = contacts
    ? [
        { label: "Active", value: contacts.active },
        { label: "Unsubscribed", value: contacts.unsubscribed },
        { label: "Suppressed", value: contacts.suppressed },
      ].filter((item) => item.value > 0)
    : [];
  const lists = (overview?.lists.largest ?? [])
    .filter((list) => list.memberCount > 0)
    .map((list) => ({ label: list.name, value: list.memberCount }));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <HorizontalBarChart
        title="Audience status"
        subtitle={
          contacts
            ? `${numberFormat.format(contacts.active)} of ${numberFormat.format(contacts.total)} can receive email`
            : undefined
        }
        loading={!overview}
        data={status}
      />
      <HorizontalBarChart
        title="Largest lists"
        loading={!overview}
        data={lists}
        emptyTitle="No list members yet"
        emptyDescription="Add contacts to a list to send them a campaign."
      />
    </div>
  );
}
