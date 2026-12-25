export const PAGE_SIZE = 50;

/** Asks for one row more than a page holds, which tells if there is a next page. */
export function pageRange(page: number): { limit: number; offset: number } {
  return { limit: PAGE_SIZE + 1, offset: (page - 1) * PAGE_SIZE };
}

type PagedQuery<T> = { data: T[] | undefined; isPlaceholderData: boolean };

export function usePageRows<T>(
  { data, isPlaceholderData }: PagedQuery<T>,
  page: number,
  setPage: (page: number) => void,
): { rows: T[] | undefined; hasNext: boolean } {
  // Deleting the last row of the last page leaves that page empty.
  if (page > 1 && !isPlaceholderData && data?.length === 0) {
    setPage(page - 1);
  }

  return {
    rows: data?.slice(0, PAGE_SIZE),
    hasNext: (data?.length ?? 0) > PAGE_SIZE,
  };
}
