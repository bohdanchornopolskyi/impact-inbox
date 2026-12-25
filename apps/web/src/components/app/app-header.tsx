"use client";

import Link from "next/link";
import {
  AppBar,
  AppBarDivider,
  AppBarEnd,
  AppBarStart,
  Logo,
} from "@repo/ui/client";
import { AccountMenu } from "@/components/app/account-menu";
import { OrgWorkspaceSwitcher } from "@/components/app/org-workspace-switcher";
import { WorkspaceMenu, WorkspaceNav } from "@/components/app/workspace-nav";
import { useSession } from "@/contexts/session-context";
import { useOptionalWorkspace } from "@/contexts/workspace-context";
import { resolveHomeHref } from "@/lib/app-navigation";

export function AppHeader() {
  const { workspaces } = useSession();
  const workspaceContext = useOptionalWorkspace();
  const homeHref = resolveHomeHref(
    workspaceContext?.workspace.slug,
    workspaces,
  );

  return (
    <AppBar>
      <AppBarStart>
        <Link
          href={homeHref}
          className="flex shrink-0 items-center justify-center no-underline max-lg:min-h-11 max-lg:min-w-11 hover:[&_span:last-child]:text-accent-deep max-sm:[&_span:last-child]:sr-only"
        >
          <Logo compact />
        </Link>
        <WorkspaceNav />
      </AppBarStart>

      <AppBarEnd>
        <OrgWorkspaceSwitcher />
        <AppBarDivider />
        <AccountMenu />
        <WorkspaceMenu />
      </AppBarEnd>
    </AppBar>
  );
}
