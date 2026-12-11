import { z } from "zod";

export const MAX_SEARCH_LENGTH = 200;
export const MAX_FILTER_VALUES = 50;
export const MAX_FILTER_VALUE_LENGTH = 100;

/**
 * Validated and normalised search, filter, and pagination query parameters.
 */
export interface ParsedSearchParams {
  search: string;
  categories: string[];
  areas: string[];
  page: number;
  hasActiveQuery: boolean;
}

function firstString(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === "string") {
    return value[0];
  }
  return "";
}

function normaliseFilterList(value: unknown): string[] {
  const rawItems: unknown[] =
    typeof value === "string"
      ? [value]
      : Array.isArray(value)
        ? value
        : [];

  const result: string[] = [];
  const seen = new Set<string>();

  for (const item of rawItems) {
    if (typeof item !== "string") {
      continue;
    }

    const trimmed = item.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_FILTER_VALUE_LENGTH) {
      continue;
    }

    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(trimmed);

    if (result.length >= MAX_FILTER_VALUES) {
      break;
    }
  }

  return result;
}

function normalisePage(value: unknown): number {
  const raw = firstString(value).trim();
  if (!/^\d+$/.test(raw)) {
    return 1;
  }

  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
}

const searchParamsSchema = z
  .object({
    search: z
      .unknown()
      .optional()
      .transform((value) =>
        firstString(value).trim().slice(0, MAX_SEARCH_LENGTH),
      ),
    category: z.unknown().optional().transform(normaliseFilterList),
    area: z.unknown().optional().transform(normaliseFilterList),
    page: z.unknown().optional().transform(normalisePage),
  })
  .transform(
    ({ search, category, area, page }): ParsedSearchParams => ({
      search,
      categories: category,
      areas: area,
      page,
      hasActiveQuery:
        search.length > 0 || category.length > 0 || area.length > 0,
    }),
  );

/**
 * Parses and normalises untrusted Next.js query parameters without throwing.
 */
export function parseSearchParams(
  rawQuery: Record<string, string | string[] | undefined>,
): ParsedSearchParams {
  const parsed = searchParamsSchema.safeParse(rawQuery);
  if (!parsed.success) {
    return {
      search: "",
      categories: [],
      areas: [],
      page: 1,
      hasActiveQuery: false,
    };
  }

  return parsed.data;
}
