import { Button } from "@repo/ui/client";

type PageControlsProps = {
  page: number;
  hasNext: boolean;
  /** Set while the next page loads, so quick clicks can't run past the last one. */
  disabled: boolean;
  onPageChange: (page: number) => void;
};

export function PageControls({
  page,
  hasNext,
  disabled,
  onPageChange,
}: PageControlsProps) {
  if (page === 1 && !hasNext) {
    return null;
  }

  return (
    <nav
      aria-label="Pagination"
      className="mt-3 flex items-center justify-end gap-3"
    >
      <span role="status" className="text-sm text-text-2">
        Page {page}
      </span>
      <Button
        disabled={disabled || page === 1}
        onClick={() => onPageChange(page - 1)}
      >
        Previous
      </Button>
      <Button
        disabled={disabled || !hasNext}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </Button>
    </nav>
  );
}
