import Link from "next/link";

export default function WorkspaceNotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <h1 className="text-2xl leading-normal font-semibold text-text">
        Workspace not found
      </h1>
      <p className="max-w-md text-sm text-text-2">
        This workspace does not exist or you do not have access to it.
      </p>
      <Link
        href="/"
        className="text-sm font-medium text-text underline-offset-4 hover:underline"
      >
        Back to home
      </Link>
    </div>
  );
}
