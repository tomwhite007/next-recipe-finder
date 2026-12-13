import { ServerCache, getServerCache } from "@/lib/cache/serverCache";
import {
  combineFilteredMealLists,
  filterMeals,
  sortMealsByName,
} from "@/lib/domain/filters";
import {
  type MealCardDto,
  type MealDetailDto,
  parseMealId,
  toMealCardDto,
} from "@/lib/domain/meal";
import { dedupeStringsCaseInsensitive } from "@/lib/domain/strings";
import type { MealSummary } from "@/types/meal";
import {
  DEFAULT_FETCH_TIMEOUT_MS,
  DEFAULT_MEALDB_API_BASE_URL,
  type MealLookupErrorCode,
  type ServiceError,
  type ServiceResult,
  type UpstreamErrorCode,
  assertValidTimeoutMs,
  fetchMealDbJson,
  toServiceResult,
} from "./client";
import {
  type AreaMetadata,
  type MealLookupCacheEntry,
  parseAreaMetadataPayload,
  parseCategoryListPayload,
  parseMealLookupPayload,
  parseMealSummaryListPayload,
  parseSearchMealListPayload,
} from "./schemas";

export {
  DEFAULT_FETCH_TIMEOUT_MS,
  DEFAULT_MEALDB_API_BASE_URL,
  type MealLookupErrorCode,
  type ServiceError,
  type ServiceResult,
  type UpstreamErrorCode,
};

export const METADATA_TTL_MS = 24 * 60 * 60 * 1000;
export const QUERY_TTL_MS = 5 * 60 * 1000;

export const CACHE_KEY_PREFIXES = {
  root: "mealdb:",
  categories: "mealdb:categories",
  areas: "mealdb:areas",
  search: "mealdb:search:",
  filterCategory: "mealdb:filter:category:",
  filterArea: "mealdb:filter:area:",
  detail: "mealdb:detail:",
} as const;

export interface MealDbServiceOptions {
  baseUrl?: string;
  timeoutMs?: number;
  cache?: ServerCache;
  fetchFn?: typeof fetch;
}

export interface SearchAndFilterInput {
  search?: string;
  categories?: readonly string[];
  areas?: readonly string[];
}

export interface SearchAndFilterResult {
  meals: MealCardDto[];
  appliedCategories: string[];
  appliedAreas: string[];
}

export interface MealDbService {
  getCategories(): Promise<ServiceResult<string[]>>;
  getAreas(): Promise<ServiceResult<string[]>>;
  searchAndFilterMeals(
    input: SearchAndFilterInput,
  ): Promise<ServiceResult<SearchAndFilterResult>>;
  getMealById(
    id: unknown,
  ): Promise<ServiceResult<MealDetailDto, MealLookupErrorCode>>;
  invalidateCache(prefix?: string): Promise<number>;
  invalidateMeal(id: unknown): Promise<boolean>;
}

// Canonicalise requested filters case-insensitively against cached allowlists
// and drop unrecognised values before fanning out upstream HTTP calls.
function canonicaliseAgainstAllowlist(
  requested: readonly string[],
  allowlist: readonly string[],
): string[] {
  if (requested.length === 0 || allowlist.length === 0) {
    return [];
  }

  const canonicalByLower = new Map<string, string>();
  for (const allowed of allowlist) {
    const trimmed = allowed.trim();
    if (trimmed.length === 0) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (!canonicalByLower.has(key)) {
      canonicalByLower.set(key, trimmed);
    }
  }

  const seen = new Set<string>();
  const canonical: string[] = [];

  for (const value of requested) {
    const key = value.toLowerCase();
    const matched = canonicalByLower.get(key);
    if (!matched || seen.has(key)) {
      continue;
    }

    seen.add(key);
    canonical.push(matched);
  }

  return canonical;
}

// Translate canonical `strArea` demonyms into mapped `strCountry` targets
// for `filter.php?a=`, falling back to the area name when unmapped.
function resolveAreaQueryTargets(
  appliedAreas: readonly string[],
  countriesByArea: Record<string, string[]>,
): string[] {
  const targets: string[] = [];
  for (const area of appliedAreas) {
    const countries = countriesByArea[area.toLowerCase()];
    if (countries && countries.length > 0) {
      targets.push(...countries);
    } else {
      targets.push(area);
    }
  }
  return dedupeStringsCaseInsensitive(targets);
}

/**
 * Creates a bounded, cached, timeout-guarded TheMealDB service instance.
 */
export function createMealDbService(
  options: MealDbServiceOptions = {},
): MealDbService {
  const timeoutMs = options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  assertValidTimeoutMs(timeoutMs);

  const getCache = (): ServerCache => options.cache ?? getServerCache();
  const getFetch = (): typeof fetch => options.fetchFn ?? globalThis.fetch;

  function fetchJson(endpointPath: string): Promise<unknown> {
    return fetchMealDbJson(endpointPath, {
      baseUrl: options.baseUrl,
      timeoutMs,
      fetchFn: getFetch(),
    });
  }

  function getCategories(): Promise<ServiceResult<string[]>> {
    return toServiceResult("list.php", () =>
      getCache().getOrSet(
        CACHE_KEY_PREFIXES.categories,
        async () => parseCategoryListPayload(await fetchJson("list.php?c=list")),
        {
          ttlMs: METADATA_TTL_MS,
          shouldCache: (items) => items.length > 0,
        },
      ),
    );
  }

  function getAreaMetadata(): Promise<ServiceResult<AreaMetadata>> {
    return toServiceResult("list.php", () =>
      getCache().getOrSet(
        CACHE_KEY_PREFIXES.areas,
        async () => parseAreaMetadataPayload(await fetchJson("list.php?a=list")),
        {
          ttlMs: METADATA_TTL_MS,
          shouldCache: (meta) => meta.areas.length > 0,
        },
      ),
    );
  }

  async function getAreas(): Promise<ServiceResult<string[]>> {
    const result = await getAreaMetadata();
    if (!result.ok) {
      return result;
    }
    return { ok: true, data: result.data.areas };
  }

  function fetchFilterMeals(
    prefix: string,
    queryFlag: "c" | "a",
    value: string,
  ): Promise<ServiceResult<MealSummary[]>> {
    return toServiceResult("filter.php", () =>
      getCache().getOrSet(
        `${prefix}${value.toLowerCase()}`,
        async () =>
          parseMealSummaryListPayload(
            await fetchJson(`filter.php?${queryFlag}=${encodeURIComponent(value)}`),
          ),
        {
          ttlMs: QUERY_TTL_MS,
          shouldCache: (items) => items.length > 0,
        },
      ),
    );
  }

  async function resolveCanonicalFilters(
    requestedCategories: readonly string[],
    requestedAreas: readonly string[],
  ): Promise<
    ServiceResult<{
      appliedCategories: string[];
      appliedAreas: string[];
      countriesByArea: Record<string, string[]>;
    }>
  > {
    const [categoriesResult, areasResult] = await Promise.all([
      requestedCategories.length > 0 ? getCategories() : Promise.resolve(null),
      requestedAreas.length > 0 ? getAreaMetadata() : Promise.resolve(null),
    ]);

    if (categoriesResult !== null && !categoriesResult.ok) {
      return { ok: false, error: categoriesResult.error };
    }
    if (areasResult !== null && !areasResult.ok) {
      return { ok: false, error: areasResult.error };
    }

    return {
      ok: true,
      data: {
        appliedCategories:
          categoriesResult !== null
            ? canonicaliseAgainstAllowlist(
                requestedCategories,
                categoriesResult.data,
              )
            : [],
        appliedAreas:
          areasResult !== null
            ? canonicaliseAgainstAllowlist(
                requestedAreas,
                areasResult.data.areas,
              )
            : [],
        countriesByArea:
          areasResult !== null ? areasResult.data.countriesByArea : {},
      },
    };
  }

  async function searchAndFilterMeals(
    input: SearchAndFilterInput,
  ): Promise<ServiceResult<SearchAndFilterResult>> {
    const search = (input.search ?? "").trim();
    const requestedCategories = dedupeStringsCaseInsensitive(
      input.categories ?? [],
    );
    const requestedAreas = dedupeStringsCaseInsensitive(input.areas ?? []);

    if (
      search.length === 0 &&
      requestedCategories.length === 0 &&
      requestedAreas.length === 0
    ) {
      return {
        ok: true,
        data: {
          meals: [],
          appliedCategories: [],
          appliedAreas: [],
        },
      };
    }

    const filterResolution = await resolveCanonicalFilters(
      requestedCategories,
      requestedAreas,
    );
    if (!filterResolution.ok) {
      return filterResolution;
    }

    const { appliedCategories, appliedAreas, countriesByArea } =
      filterResolution.data;

    // Short-circuit immediately when any requested filter group has zero valid
    // allowlist matches so invalid/mixed filters never trigger needless HTTP calls.
    if (
      (requestedCategories.length > 0 && appliedCategories.length === 0) ||
      (requestedAreas.length > 0 && appliedAreas.length === 0)
    ) {
      return {
        ok: true,
        data: {
          meals: [],
          appliedCategories,
          appliedAreas,
        },
      };
    }

    const areaTargets = resolveAreaQueryTargets(appliedAreas, countriesByArea);

    // Path 1 (ADR-004): fetch search.php once and filter in memory against both
    // canonical demonyms and resolved country targets without N+1 detail calls.
    if (search.length > 0) {
      const searchResult = await toServiceResult("search.php", () =>
        getCache().getOrSet(
          `${CACHE_KEY_PREFIXES.search}${search.toLowerCase()}`,
          async () =>
            parseSearchMealListPayload(
              await fetchJson(`search.php?s=${encodeURIComponent(search)}`),
            ),
          {
            ttlMs: QUERY_TTL_MS,
            shouldCache: (items) => items.length > 0,
          },
        ),
      );

      if (!searchResult.ok) {
        return searchResult;
      }

      const expandedAreas = dedupeStringsCaseInsensitive([
        ...appliedAreas,
        ...areaTargets,
      ]);

      const filtered = filterMeals(searchResult.data, {
        categories: appliedCategories,
        areas: expandedAreas,
      });

      return {
        ok: true,
        data: {
          meals: sortMealsByName(filtered).map(toMealCardDto),
          appliedCategories,
          appliedAreas,
        },
      };
    }

    // Path 2 (ADR-004): fan out parallel filter.php calls, union within each
    // filter type (OR), and intersect across category/area groups (AND).
    const [categoryResults, areaResults] = await Promise.all([
      Promise.all(
        appliedCategories.map((category) =>
          fetchFilterMeals(CACHE_KEY_PREFIXES.filterCategory, "c", category),
        ),
      ),
      Promise.all(
        areaTargets.map((areaTarget) =>
          fetchFilterMeals(CACHE_KEY_PREFIXES.filterArea, "a", areaTarget),
        ),
      ),
    ]);

    const categoryLists: MealSummary[][] = [];
    for (const result of categoryResults) {
      if (!result.ok) {
        return result;
      }
      categoryLists.push(result.data);
    }

    const areaLists: MealSummary[][] = [];
    for (const result of areaResults) {
      if (!result.ok) {
        return result;
      }
      areaLists.push(result.data);
    }

    const combined = combineFilteredMealLists({ categoryLists, areaLists });

    return {
      ok: true,
      data: {
        meals: sortMealsByName(combined).map(toMealCardDto),
        appliedCategories,
        appliedAreas,
      },
    };
  }

  async function getMealById(
    rawId: unknown,
  ): Promise<ServiceResult<MealDetailDto, MealLookupErrorCode>> {
    const validId = parseMealId(rawId);
    if (validId === null) {
      return {
        ok: false,
        error: {
          code: "INVALID_ID",
          message: "Invalid meal ID.",
        },
      };
    }

    const result = await toServiceResult("lookup.php", () =>
      getCache().getOrSet<MealLookupCacheEntry>(
        `${CACHE_KEY_PREFIXES.detail}${validId}`,
        async () =>
          parseMealLookupPayload(
            await fetchJson(`lookup.php?i=${encodeURIComponent(validId)}`),
          ),
        {
          ttlMs: QUERY_TTL_MS,
          // Avoid negative-caching transient not-found or invalid-ID responses.
          shouldCache: (entry) => entry.status === "found",
        },
      ),
    );

    if (!result.ok) {
      return result;
    }

    if (result.data.status === "invalid_id") {
      return {
        ok: false,
        error: {
          code: "INVALID_ID",
          message: "Invalid meal ID.",
        },
      };
    }

    if (result.data.status === "not_found") {
      return {
        ok: false,
        error: {
          code: "NOT_FOUND",
          message: "Meal not found.",
        },
      };
    }

    return {
      ok: true,
      data: result.data.meal,
    };
  }

  function invalidateCache(
    prefix: string = CACHE_KEY_PREFIXES.root,
  ): Promise<number> {
    return getCache().invalidateByPrefix(prefix);
  }

  async function invalidateMeal(id: unknown): Promise<boolean> {
    const validId = parseMealId(id);
    if (validId === null) {
      return false;
    }

    return getCache().invalidate(`${CACHE_KEY_PREFIXES.detail}${validId}`);
  }

  return {
    getCategories,
    getAreas,
    searchAndFilterMeals,
    getMealById,
    invalidateCache,
    invalidateMeal,
  };
}

const defaultService = createMealDbService();

function resolveService(options?: MealDbServiceOptions): MealDbService {
  return options === undefined ? defaultService : createMealDbService(options);
}

export function getCategories(
  options?: MealDbServiceOptions,
): Promise<ServiceResult<string[]>> {
  return resolveService(options).getCategories();
}

export function getAreas(
  options?: MealDbServiceOptions,
): Promise<ServiceResult<string[]>> {
  return resolveService(options).getAreas();
}

export function searchAndFilterMeals(
  input: SearchAndFilterInput,
  options?: MealDbServiceOptions,
): Promise<ServiceResult<SearchAndFilterResult>> {
  return resolveService(options).searchAndFilterMeals(input);
}

export function getMealById(
  id: unknown,
  options?: MealDbServiceOptions,
): Promise<ServiceResult<MealDetailDto, MealLookupErrorCode>> {
  return resolveService(options).getMealById(id);
}

export function invalidateMealDbCache(
  prefix?: string,
  options?: MealDbServiceOptions,
): Promise<number> {
  return resolveService(options).invalidateCache(prefix);
}

export function invalidateMealById(
  id: unknown,
  options?: MealDbServiceOptions,
): Promise<boolean> {
  return resolveService(options).invalidateMeal(id);
}
