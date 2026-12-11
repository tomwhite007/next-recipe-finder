export const DEFAULT_PAGE_SIZE = 12;

/**
 * Sliced page items along with clamped pagination metadata.
 */
export interface PaginatedResult<T> {
  items: T[];
  totalItems: number;
  currentPage: number;
  totalPages: number;
}

/**
 * Slices a list of items into a single page, clamping out-of-range page numbers.
 *
 * @throws {RangeError} When `pageSize` is not a positive integer.
 */
export function paginateItems<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize = DEFAULT_PAGE_SIZE,
): PaginatedResult<T> {
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new RangeError("pageSize must be a positive integer");
  }

  const totalItems = items.length;
  if (totalItems === 0) {
    return {
      items: [],
      totalItems: 0,
      currentPage: 1,
      totalPages: 0,
    };
  }

  const totalPages = Math.ceil(totalItems / pageSize);
  const currentPage =
    Number.isInteger(requestedPage) && requestedPage >= 1
      ? Math.min(requestedPage, totalPages)
      : 1;

  const start = (currentPage - 1) * pageSize;

  return {
    items: items.slice(start, start + pageSize),
    totalItems,
    currentPage,
    totalPages,
  };
}
