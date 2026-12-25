"use client";

import Link from "next/link";
import type { ReactNode } from "react";

type FeatureLockProps = {
  locked: boolean;
  orgId: string;
  title?: string;
  description?: string;
  children: ReactNode;
};

export function FeatureLock({
  locked,
  orgId,
  title = "Contacts are locked",
  description = "Subscribe to import contacts and manage lists. Templates remain available in template access mode.",
  children,
}: FeatureLockProps) {
  if (!locked) {
    return children;
  }

  return (
    <div className="grid grid-cols-1 *:col-start-1 *:row-start-1">
      <div inert className="min-w-0 select-none opacity-40">
        {children}
      </div>
      <div className="relative flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md rounded-lg border border-border bg-surface p-6 text-center shadow-lg">
          <p className="text-sm font-semibold text-text">{title}</p>
          <p className="mt-2 text-sm text-text-2">{description}</p>
          <Link
            href={`/org/${orgId}/settings`}
            className="mt-4 inline-flex text-sm font-medium text-text underline-offset-4 hover:underline"
          >
            View organization settings
          </Link>
        </div>
      </div>
    </div>
  );
}
