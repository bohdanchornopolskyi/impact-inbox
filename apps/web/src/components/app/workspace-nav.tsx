"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import {
  AppBarNav,
  Button,
  Drawer,
  sidebarItemClassName,
  topNavItemClassName,
} from "@repo/ui/client";
import { useOptionalWorkspace } from "@/contexts/workspace-context";

const navItems = [
  { label: "Overview", suffix: "" },
  { label: "Templates", suffix: "/templates" },
  { label: "Contacts", suffix: "/contacts" },
  { label: "Campaigns", suffix: "/campaigns" },
  { label: "Settings", suffix: "/settings" },
] as const;

function navLinks(slug: string, pathname: string) {
  const basePath = `/${slug}`;

  return navItems.map(({ label, suffix }) => {
    const href = `${basePath}${suffix}`;
    const isActive =
      suffix === "" ? pathname === basePath : pathname.startsWith(href);
    return { label, href, isActive };
  });
}

export function WorkspaceNav() {
  const pathname = usePathname();
  const workspaceContext = useOptionalWorkspace();

  if (!workspaceContext) {
    return null;
  }

  return (
    <AppBarNav aria-label="Workspace" className="max-lg:hidden">
      {navLinks(workspaceContext.workspace.slug, pathname).map(
        ({ label, href, isActive }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={topNavItemClassName({ active: isActive })}
          >
            {label}
          </Link>
        ),
      )}
    </AppBarNav>
  );
}

export function WorkspaceMenu() {
  const pathname = usePathname();
  const workspaceContext = useOptionalWorkspace();
  // Holding the path instead of a boolean also closes the menu on browser back.
  const [openPath, setOpenPath] = useState<string | null>(null);
  const isOpen = openPath === pathname;
  if (openPath !== null && !isOpen) {
    setOpenPath(null);
  }

  if (!workspaceContext) {
    return null;
  }

  const { workspace } = workspaceContext;

  return (
    <>
      <Button
        variant="ghost"
        size="lg"
        icon
        aria-label="Menu"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className="min-h-11 min-w-11 lg:hidden"
        onClick={() => setOpenPath(pathname)}
      >
        <Menu />
      </Button>
      <Drawer
        open={isOpen}
        onOpenChange={(open) => setOpenPath(open ? pathname : null)}
        title="Menu"
        description={workspace.name}
        className="max-w-72 [&_button]:min-h-11"
      >
        <nav aria-label="Workspace" className="flex flex-col gap-1">
          {navLinks(workspace.slug, pathname).map(
            ({ label, href, isActive }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={sidebarItemClassName({
                  active: isActive,
                  className: "min-h-11 px-3",
                })}
                onClick={() => setOpenPath(null)}
              >
                {label}
              </Link>
            ),
          )}
        </nav>
      </Drawer>
    </>
  );
}
