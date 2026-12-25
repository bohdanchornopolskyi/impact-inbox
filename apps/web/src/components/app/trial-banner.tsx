"use client";

import Link from "next/link";
import type { OrganizationListItemData } from "@repo/shared";
import { format } from "date-fns";
import { getTrialStatus } from "@/lib/org/trial-status";

type TrialBannerProps = {
  organization: OrganizationListItemData;
};

export function TrialBanner({ organization }: TrialBannerProps) {
  const trial = getTrialStatus(organization);

  if (!trial) {
    return null;
  }

  const dayLabel = trial.daysRemaining === 1 ? "day" : "days";

  return (
    <section className="rounded-2xl border border-border bg-surface-sunken px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-2xs font-medium tracking-wide text-text-3 uppercase">
            Trial
          </p>
          <p className="mt-1 text-sm text-text">
            {trial.daysRemaining > 0
              ? `${trial.daysRemaining} ${dayLabel} left in your full-access trial.`
              : "Your trial ends today."}
          </p>
          <p className="mt-1 text-2xs text-text-2">
            Trial ends {format(trial.endsAt, "PPp")}. No card required.
          </p>
        </div>
        <Link
          href={`/org/${organization.id}/settings`}
          className="text-sm font-medium text-text underline-offset-4 hover:underline"
        >
          Organization settings
        </Link>
      </div>
    </section>
  );
}
