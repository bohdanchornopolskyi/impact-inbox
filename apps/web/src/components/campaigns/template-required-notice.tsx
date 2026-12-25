import Link from "next/link";
import { useWorkspace } from "@/contexts/workspace-context";

export function TemplateRequiredNotice() {
  const { workspace } = useWorkspace();

  return (
    <p className="text-sm text-text-2">
      You need a template first.{" "}
      <Link
        href={`/${workspace.slug}/templates`}
        className="font-medium text-text underline underline-offset-4"
      >
        Create a template
      </Link>
    </p>
  );
}
