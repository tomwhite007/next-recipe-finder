/**
 * Options controlling case-insensitive string deduplication.
 */
export interface DedupeStringsOptions {
  /** Maximum trimmed character length allowed per entry. */
  maxLength?: number;
  /** Maximum number of unique entries to return. */
  maxItems?: number;
}

/**
 * Trims string values, filters out non-strings, blanks, and overlong items,
 * and deduplicates case-insensitively whilst preserving first-seen casing.
 */
export function dedupeStringsCaseInsensitive(
  values: Iterable<unknown>,
  options: DedupeStringsOptions = {},
): string[] {
  const { maxLength, maxItems } = options;
  if (maxItems !== undefined && maxItems <= 0) {
    return [];
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    if (typeof value !== "string") {
      continue;
    }

    const trimmed = value.trim();
    if (
      trimmed.length === 0 ||
      (maxLength !== undefined && trimmed.length > maxLength)
    ) {
      continue;
    }

    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(trimmed);

    if (maxItems !== undefined && result.length >= maxItems) {
      break;
    }
  }

  return result;
}
