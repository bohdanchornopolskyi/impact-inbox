"use client";

import Link from "next/link";
import { useWorkspace } from "@/contexts/workspace-context";

export function BackLink({
  path,
  children,
}: {
  /** Path inside the workspace, such as "/campaigns". */
  path: string;
  children: string;
}) {
  const { workspace } = useWorkspace();

  return (
    <Link
      href={`/${workspace.slug}${path}`}
      className="w-fit text-sm text-text-2 hover:underline"
    >
      ← {children}
    </Link>
  );
}
