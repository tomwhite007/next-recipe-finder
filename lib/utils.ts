export function buildFilterUrl(options: {
  categories?: string[];
  areas?: string[];
  searchQuery?: string;
  page?: number;
}): string {
  const { categories = [], areas = [], searchQuery, page } = options;
  const params = new URLSearchParams();

  if (searchQuery) params.set("search", searchQuery);
  categories.forEach((cat) => params.append("category", cat));
  areas.forEach((area) => params.append("area", area));
  if (page !== undefined) params.set("page", page.toString());

  return `/?${params.toString()}`;
}

/**
 * Remove an item from an array (immutable)
 *
 * @param array - Source array
 * @param item - Item to remove
 * @returns New array without the specified item
 *
 * @example
 * removeFromArray(['a', 'b', 'c'], 'b')
 * // Returns: ['a', 'c']
 */
export function removeFromArray<T>(array: T[], item: T): T[] {
  return array.filter((i) => i !== item);
}
