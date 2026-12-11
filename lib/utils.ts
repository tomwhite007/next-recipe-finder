import { parseSearchParams } from "@/lib/schemas/query";

/**
 * Options for building a canonical root search and filter URL.
 */
export interface BuildFilterUrlOptions {
  categories?: readonly string[];
  areas?: readonly string[];
  searchQuery?: string;
  page?: number;
}

/**
 * Builds a clean `/` or `/?...` URL preserving active search, filter, and page
 * state whilst omitting blank values and page 1.
 */
export function buildFilterUrl(options: BuildFilterUrlOptions): string {
  const { categories = [], areas = [], searchQuery, page } = options;
  const params = new URLSearchParams();

  const trimmedSearch = searchQuery?.trim() ?? "";
  if (trimmedSearch.length > 0) {
    params.set("search", trimmedSearch);
  }

  for (const category of categories) {
    const trimmedCategory = category.trim();
    if (trimmedCategory.length > 0) {
      params.append("category", trimmedCategory);
    }
  }

  for (const area of areas) {
    const trimmedArea = area.trim();
    if (trimmedArea.length > 0) {
      params.append("area", trimmedArea);
    }
  }

  if (page !== undefined && Number.isInteger(page) && page > 1) {
    params.set("page", page.toString());
  }

  const queryString = params.toString();
  return queryString.length > 0 ? `/?${queryString}` : "/";
}

/**
 * Remove an item from an array (immutable).
 *
 * @param array - Source array
 * @param item - Item to remove
 * @returns New array without the specified item
 *
 * @example
 * removeFromArray(['a', 'b', 'c'], 'b')
 * // Returns: ['a', 'c']
 */
export function removeFromArray<T>(array: readonly T[], item: T): T[] {
  return array.filter((i) => i !== item);
}

/**
 * Validates and canonicalises an untrusted return path to `"/"` or `"/?..."`,
 * rejecting open-redirect attempts, control characters, and non-root paths.
 */
export function getSafeReturnPath(
  raw: string | string[] | undefined,
): string {
  if (typeof raw !== "string" || /[\u0000-\u001f\u007f]/.test(raw)) {
    return "/";
  }

  if (raw === "/") {
    return "/";
  }

  if (!raw.startsWith("/?")) {
    return "/";
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(raw, "https://example.invalid");
  } catch {
    return "/";
  }

  if (
    parsedUrl.origin !== "https://example.invalid" ||
    parsedUrl.pathname !== "/"
  ) {
    return "/";
  }

  const parsedParams = parseSearchParams({
    search: parsedUrl.searchParams.getAll("search"),
    category: parsedUrl.searchParams.getAll("category"),
    area: parsedUrl.searchParams.getAll("area"),
    page: parsedUrl.searchParams.getAll("page"),
  });

  return buildFilterUrl({
    searchQuery: parsedParams.search,
    categories: parsedParams.categories,
    areas: parsedParams.areas,
    page: parsedParams.page,
  });
}
