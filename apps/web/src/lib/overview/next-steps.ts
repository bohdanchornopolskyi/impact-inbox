import {
  formatPhysicalAddress,
  isPlaceholderAddress,
  type SendProviderData,
  type WorkspaceDetailData,
  type WorkspaceOverviewData,
} from "@repo/shared";

export type NextStep = { label: string; description: string; path: string };

/** What a workspace still needs before its first campaign, in the order to do it. */
export function nextSteps({
  overview,
  providers,
  address,
}: {
  overview: WorkspaceOverviewData;
  /** `undefined` while unknown, which leaves the step out. */
  providers: Pick<SendProviderData, "isDefault">[] | undefined;
  address: WorkspaceDetailData["physicalAddress"];
}): NextStep[] {
  const formattedAddress = formatPhysicalAddress(address);
  const steps: (NextStep & { isMissing: boolean })[] = [
    {
      label: "Add contacts",
      description: "Import a CSV file or add people one by one.",
      path: "/contacts",
      isMissing: overview.contacts.total === 0,
    },
    {
      label: "Create a list",
      description: "Every campaign goes to one list.",
      path: "/contacts/lists",
      isMissing: overview.lists.total === 0,
    },
    {
      label: "Create a template",
      description: "Design the email you want to send.",
      path: "/templates",
      isMissing: overview.templates === 0,
    },
    {
      label: "Set up a send provider",
      description: "Connect the service that delivers your emails.",
      path: "/settings?tab=send-providers",
      isMissing:
        providers !== undefined && !providers.some((item) => item.isDefault),
    },
    {
      label: "Add your postal address",
      description: "It is required in every marketing email.",
      path: "/settings",
      isMissing: !formattedAddress || isPlaceholderAddress(formattedAddress),
    },
    {
      label: "Create a campaign",
      description: "Pick a template and a list, then send or schedule it.",
      path: "/campaigns",
      isMissing: overview.campaigns === 0,
    },
  ];

  return steps
    .filter((step) => step.isMissing)
    .map(({ label, description, path }) => ({ label, description, path }));
}
