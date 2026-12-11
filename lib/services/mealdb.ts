import { z } from "zod";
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
  toMealDetailDto,
} from "@/lib/domain/meal";
import type { Meal, MealSummary } from "@/types/meal";

export const DEFAULT_MEALDB_API_BASE_URL =
  "https://www.themealdb.com/api/json/v1/1";
export const DEFAULT_FETCH_TIMEOUT_MS = 8_000;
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

export type UpstreamErrorCode =
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "UPSTREAM_ERROR"
  | "INVALID_RESPONSE"
  | "CONFIG_ERROR";

export type MealLookupErrorCode =
  | UpstreamErrorCode
  | "INVALID_ID"
  | "NOT_FOUND";

export interface ServiceError<TCode extends string = UpstreamErrorCode> {
  code: TCode;
  message: string;
  status?: number;
}

export type ServiceResult<T, TCode extends string = UpstreamErrorCode> =
  | { ok: true; data: T }
  | { ok: false; error: ServiceError<TCode> };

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
  availableCategories?: readonly string[];
  availableAreas?: readonly string[];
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
  invalidateCache(prefix?: string): number;
  invalidateMeal(id: unknown): boolean;
}

type MealLookupCacheEntry =
  | { status: "found"; meal: MealDetailDto }
  | { status: "not_found" }
  | { status: "invalid_id" };

interface AreaMetadata {
  areas: string[];
  countriesByArea: Record<string, string[]>;
}

const INGREDIENT_FIELD_PATTERN = /^strIngredient([1-9]\d*)$/;
const MEASURE_FIELD_PATTERN = /^strMeasure([1-9]\d*)$/;

const nullableStringToNull = z
  .string()
  .nullish()
  .transform((value) => value ?? null);

const mealSchema = z
  .looseObject({
    idMeal: z.string().trim().min(1),
    strMeal: z.string(),
    strCategory: nullableStringToNull,
    strArea: nullableStringToNull,
    strCountry: nullableStringToNull,
    strInstructions: nullableStringToNull,
    strMealThumb: nullableStringToNull,
    strTags: nullableStringToNull,
    strYoutube: nullableStringToNull,
  })
  .transform((raw, ctx): Meal => {
    const meal: Meal = {
      idMeal: raw.idMeal,
      strMeal: raw.strMeal,
      strCategory: raw.strCategory,
      strArea: raw.strArea,
      strCountry: raw.strCountry,
      strInstructions: raw.strInstructions,
      strMealThumb: raw.strMealThumb,
      strTags: raw.strTags,
      strYoutube: raw.strYoutube,
    };

    let hasInvalidDynamicField = false;

    for (const [key, value] of Object.entries(raw)) {
      const ingredientMatch = INGREDIENT_FIELD_PATTERN.exec(key);
      const measureMatch = MEASURE_FIELD_PATTERN.exec(key);
      if (ingredientMatch === null && measureMatch === null) {
        continue;
      }

      if (
        value !== null &&
        value !== undefined &&
        typeof value !== "string"
      ) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${key} must be a string, null, or undefined.`,
        });
        hasInvalidDynamicField = true;
        continue;
      }

      if (ingredientMatch !== null) {
        meal[`strIngredient${Number(ingredientMatch[1])}`] = value ?? null;
      } else if (measureMatch !== null) {
        meal[`strMeasure${Number(measureMatch[1])}`] = value ?? null;
      }
    }

    if (hasInvalidDynamicField) {
      return z.NEVER;
    }

    return meal;
  });

const mealSummarySchema = z.object({
  idMeal: z.string().trim().min(1),
  strMeal: z.string(),
  strMealThumb: nullableStringToNull,
  strArea: nullableStringToNull,
  strCountry: nullableStringToNull,
});

const categoryItemSchema = z.object({
  strCategory: z.string().nullish(),
});

const areaItemSchema = z.object({
  strArea: z.string().nullish(),
  strCountry: z.string().nullish(),
});

const baseUrlSchema = z
  .string()
  .optional()
  .transform((rawValue, ctx): string => {
    const trimmed = (rawValue ?? "").trim();
    if (trimmed.length === 0) {
      return DEFAULT_MEALDB_API_BASE_URL;
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      ctx.addIssue({
        code: "custom",
        message: "MEALDB_API_BASE_URL must be a valid HTTP or HTTPS URL.",
      });
      return z.NEVER;
    }

    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      ctx.addIssue({
        code: "custom",
        message: "MEALDB_API_BASE_URL must use http or https protocol.",
      });
      return z.NEVER;
    }

    if (parsed.username !== "" || parsed.password !== "") {
      ctx.addIssue({
        code: "custom",
        message: "MEALDB_API_BASE_URL must not contain credentials.",
      });
      return z.NEVER;
    }

    if (parsed.search !== "" || parsed.hash !== "") {
      ctx.addIssue({
        code: "custom",
        message:
          "MEALDB_API_BASE_URL must not contain query parameters or fragments.",
      });
      return z.NEVER;
    }

    return parsed.toString().replace(/\/+$/, "");
  });

/**
 * Private sentinel error thrown inside `ServerCache.getOrSet` fetchers so
 * upstream, configuration, and payload failures are never cached.
 */
class MealDbRequestError extends Error {
  readonly serviceError: ServiceError<UpstreamErrorCode>;

  constructor(serviceError: ServiceError<UpstreamErrorCode>) {
    super(serviceError.message);
    this.name = "MealDbRequestError";
    this.serviceError = serviceError;
  }
}

function assertValidTimeoutMs(timeoutMs: number): void {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError("timeoutMs must be a finite positive number");
  }
}

function isTimeoutOrAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

function resolveBaseUrl(override?: string): ServiceResult<string> {
  const candidate = override ?? process.env.MEALDB_API_BASE_URL;
  const parsed = baseUrlSchema.safeParse(candidate);

  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "CONFIG_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Invalid MEALDB_API_BASE_URL configuration.",
      },
    };
  }

  return { ok: true, data: parsed.data };
}

function extractMealsField(payload: unknown): unknown {
  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload) ||
    !Object.prototype.hasOwnProperty.call(payload, "meals")
  ) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB response payload is missing a meals property.",
    });
  }

  return (payload as { meals: unknown }).meals;
}

function parseCategoryListPayload(payload: unknown): string[] {
  const meals = extractMealsField(payload);
  if (meals === null) {
    return [];
  }
  if (!Array.isArray(meals)) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB strCategory list payload is not an array.",
    });
  }

  const parsed = z.array(categoryItemSchema).safeParse(meals);
  if (!parsed.success) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB strCategory list contains invalid items.",
    });
  }

  const seen = new Set<string>();
  const values: string[] = [];

  for (const item of parsed.data) {
    if (typeof item.strCategory !== "string") {
      continue;
    }

    const trimmed = item.strCategory.trim();
    if (trimmed.length === 0) {
      continue;
    }

    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    values.push(trimmed);
  }

  return values.sort((a, b) =>
    a.localeCompare(b, "en-GB", { sensitivity: "base" }),
  );
}

function parseAreaMetadataPayload(payload: unknown): AreaMetadata {
  const meals = extractMealsField(payload);
  if (meals === null) {
    return { areas: [], countriesByArea: {} };
  }
  if (!Array.isArray(meals)) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB strArea list payload is not an array.",
    });
  }

  const parsed = z.array(areaItemSchema).safeParse(meals);
  if (!parsed.success) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB strArea list contains invalid items.",
    });
  }

  const seenAreas = new Set<string>();
  const seenCountriesByArea = new Map<string, Set<string>>();
  const areas: string[] = [];
  const countriesByArea: Record<string, string[]> = {};

  for (const item of parsed.data) {
    if (typeof item.strArea !== "string") {
      continue;
    }

    const trimmedArea = item.strArea.trim();
    if (trimmedArea.length === 0) {
      continue;
    }

    const areaKey = trimmedArea.toLowerCase();
    if (!seenAreas.has(areaKey)) {
      seenAreas.add(areaKey);
      areas.push(trimmedArea);
    }

    if (typeof item.strCountry !== "string") {
      continue;
    }

    const trimmedCountry = item.strCountry.trim();
    if (trimmedCountry.length === 0) {
      continue;
    }

    let seenCountries = seenCountriesByArea.get(areaKey);
    if (!seenCountries) {
      seenCountries = new Set<string>();
      seenCountriesByArea.set(areaKey, seenCountries);
    }

    const countryKey = trimmedCountry.toLowerCase();
    if (seenCountries.has(countryKey)) {
      continue;
    }

    seenCountries.add(countryKey);
    const list = countriesByArea[areaKey] ?? [];
    list.push(trimmedCountry);
    countriesByArea[areaKey] = list;
  }

  areas.sort((a, b) => a.localeCompare(b, "en-GB", { sensitivity: "base" }));

  return { areas, countriesByArea };
}

function parseMealSummaryListPayload(payload: unknown): MealSummary[] {
  const meals = extractMealsField(payload);
  if (meals === null) {
    return [];
  }
  if (!Array.isArray(meals)) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB filter response is not an array.",
    });
  }

  const parsed = z.array(mealSummarySchema).safeParse(meals);
  if (!parsed.success) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB filter response contains invalid meal summaries.",
    });
  }

  return parsed.data;
}

function parseMealListPayload(payload: unknown): Meal[] {
  const meals = extractMealsField(payload);
  if (meals === null) {
    return [];
  }
  if (!Array.isArray(meals)) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB search response is not an array.",
    });
  }

  const parsed = z.array(mealSchema).safeParse(meals);
  if (!parsed.success) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB search response contains invalid meal records.",
    });
  }

  return parsed.data;
}

function parseMealLookupPayload(payload: unknown): MealLookupCacheEntry {
  const meals = extractMealsField(payload);
  if (typeof meals === "string") {
    return { status: "invalid_id" };
  }
  if (meals === null) {
    return { status: "not_found" };
  }
  if (!Array.isArray(meals)) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB lookup response is not an array.",
    });
  }
  if (meals.length === 0) {
    return { status: "not_found" };
  }

  const parsed = mealSchema.safeParse(meals[0]);
  if (!parsed.success) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB lookup response contains an invalid meal record.",
    });
  }

  return {
    status: "found",
    meal: toMealDetailDto(parsed.data),
  };
}

function dedupeFilterInputs(values?: readonly string[]): string[] {
  if (!values || values.length === 0) {
    return [];
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      continue;
    }

    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(trimmed);
  }

  return result;
}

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
  return dedupeFilterInputs(targets);
}

async function toServiceResult<T>(
  operation: () => Promise<T>,
): Promise<ServiceResult<T>> {
  try {
    const data = await operation();
    return { ok: true, data };
  } catch (error: unknown) {
    if (error instanceof MealDbRequestError) {
      return { ok: false, error: error.serviceError };
    }
    return {
      ok: false,
      error: {
        code: "INVALID_RESPONSE",
        message: "Unexpected failure while processing TheMealDB response.",
      },
    };
  }
}

/**
 * Creates a bounded, cached, timeout-guarded TheMealDB service instance.
 */
export function createMealDbService(
  options: MealDbServiceOptions = {},
): MealDbService {
  const timeoutMs = options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  assertValidTimeoutMs(timeoutMs);

  const cache = options.cache ?? getServerCache();
  const fetchFn = options.fetchFn ?? globalThis.fetch;

  async function fetchMealDbJson(endpointPath: string): Promise<unknown> {
    const baseUrlResult = resolveBaseUrl(options.baseUrl);
    if (!baseUrlResult.ok) {
      throw new MealDbRequestError(baseUrlResult.error);
    }

    const requestUrl = `${baseUrlResult.data}/${endpointPath}`;
    let response: Response;

    try {
      response = await fetchFn(requestUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error: unknown) {
      if (isTimeoutOrAbortError(error)) {
        throw new MealDbRequestError({
          code: "TIMEOUT",
          message: "TheMealDB request timed out.",
        });
      }

      throw new MealDbRequestError({
        code: "NETWORK_ERROR",
        message: "Failed to reach TheMealDB upstream service.",
      });
    }

    if (!response.ok) {
      throw new MealDbRequestError({
        code: "UPSTREAM_ERROR",
        message: `TheMealDB returned HTTP ${response.status}.`,
        status: response.status,
      });
    }

    try {
      return await response.json();
    } catch (error: unknown) {
      if (isTimeoutOrAbortError(error)) {
        throw new MealDbRequestError({
          code: "TIMEOUT",
          message: "TheMealDB response body timed out.",
        });
      }

      throw new MealDbRequestError({
        code: "INVALID_RESPONSE",
        message: "TheMealDB returned invalid JSON.",
      });
    }
  }

  function getCategories(): Promise<ServiceResult<string[]>> {
    return toServiceResult(() =>
      cache.getOrSet(
        CACHE_KEY_PREFIXES.categories,
        async () => {
          const payload = await fetchMealDbJson("list.php?c=list");
          return parseCategoryListPayload(payload);
        },
        {
          ttlMs: METADATA_TTL_MS,
          shouldCache: (items) => items.length > 0,
        },
      ),
    );
  }

  function getAreaMetadata(): Promise<ServiceResult<AreaMetadata>> {
    return toServiceResult(() =>
      cache.getOrSet(
        CACHE_KEY_PREFIXES.areas,
        async () => {
          const payload = await fetchMealDbJson("list.php?a=list");
          return parseAreaMetadataPayload(payload);
        },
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

  function fetchCategoryMeals(
    category: string,
  ): Promise<ServiceResult<MealSummary[]>> {
    return toServiceResult(() =>
      cache.getOrSet(
        `${CACHE_KEY_PREFIXES.filterCategory}${category.toLowerCase()}`,
        async () => {
          const payload = await fetchMealDbJson(
            `filter.php?c=${encodeURIComponent(category)}`,
          );
          return parseMealSummaryListPayload(payload);
        },
        {
          ttlMs: QUERY_TTL_MS,
          shouldCache: (items) => items.length > 0,
        },
      ),
    );
  }

  function fetchAreaMeals(area: string): Promise<ServiceResult<MealSummary[]>> {
    return toServiceResult(() =>
      cache.getOrSet(
        `${CACHE_KEY_PREFIXES.filterArea}${area.toLowerCase()}`,
        async () => {
          const payload = await fetchMealDbJson(
            `filter.php?a=${encodeURIComponent(area)}`,
          );
          return parseMealSummaryListPayload(payload);
        },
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
    availableCategories?: readonly string[],
    availableAreas?: readonly string[],
  ): Promise<
    ServiceResult<{
      appliedCategories: string[];
      appliedAreas: string[];
      countriesByArea: Record<string, string[]>;
    }>
  > {
    const needCategories =
      requestedCategories.length > 0 && availableCategories === undefined;
    const needAreas =
      requestedAreas.length > 0 && availableAreas === undefined;

    const [categoriesResult, areasResult] = await Promise.all([
      needCategories ? getCategories() : Promise.resolve(null),
      needAreas ? getAreaMetadata() : Promise.resolve(null),
    ]);

    if (categoriesResult !== null && !categoriesResult.ok) {
      return { ok: false, error: categoriesResult.error };
    }
    if (areasResult !== null && !areasResult.ok) {
      return { ok: false, error: areasResult.error };
    }

    const categoryAllowlist =
      availableCategories ??
      (categoriesResult?.ok ? categoriesResult.data : []);
    const areaAllowlist =
      availableAreas ?? (areasResult?.ok ? areasResult.data.areas : []);
    const countriesByArea = areasResult?.ok
      ? areasResult.data.countriesByArea
      : (cache.get<AreaMetadata>(CACHE_KEY_PREFIXES.areas)?.countriesByArea ??
        {});

    return {
      ok: true,
      data: {
        appliedCategories:
          requestedCategories.length > 0
            ? canonicaliseAgainstAllowlist(
                requestedCategories,
                categoryAllowlist,
              )
            : [],
        appliedAreas:
          requestedAreas.length > 0
            ? canonicaliseAgainstAllowlist(requestedAreas, areaAllowlist)
            : [],
        countriesByArea,
      },
    };
  }

  async function searchAndFilterMeals(
    input: SearchAndFilterInput,
  ): Promise<ServiceResult<SearchAndFilterResult>> {
    const search = (input.search ?? "").trim();
    const requestedCategories = dedupeFilterInputs(input.categories);
    const requestedAreas = dedupeFilterInputs(input.areas);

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
      input.availableCategories,
      input.availableAreas,
    );
    if (!filterResolution.ok) {
      return filterResolution;
    }

    const { appliedCategories, appliedAreas, countriesByArea } =
      filterResolution.data;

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

    if (search.length > 0) {
      const searchResult = await toServiceResult(() =>
        cache.getOrSet(
          `${CACHE_KEY_PREFIXES.search}${search.toLowerCase()}`,
          async () => {
            const payload = await fetchMealDbJson(
              `search.php?s=${encodeURIComponent(search)}`,
            );
            return parseMealListPayload(payload);
          },
          {
            ttlMs: QUERY_TTL_MS,
            shouldCache: (items) => items.length > 0,
          },
        ),
      );

      if (!searchResult.ok) {
        return searchResult;
      }

      const expandedAreas = dedupeFilterInputs([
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

    const [categoryResults, areaResults] = await Promise.all([
      Promise.all(appliedCategories.map((category) => fetchCategoryMeals(category))),
      Promise.all(areaTargets.map((areaTarget) => fetchAreaMeals(areaTarget))),
    ]);

    for (const result of categoryResults) {
      if (!result.ok) {
        return result;
      }
    }
    for (const result of areaResults) {
      if (!result.ok) {
        return result;
      }
    }

    const categoryLists = categoryResults.map((result) =>
      result.ok ? result.data : [],
    );
    const areaLists = areaResults.map((result) =>
      result.ok ? result.data : [],
    );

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

    try {
      const entry = await cache.getOrSet<MealLookupCacheEntry>(
        `${CACHE_KEY_PREFIXES.detail}${validId}`,
        async () => {
          const payload = await fetchMealDbJson(
            `lookup.php?i=${encodeURIComponent(validId)}`,
          );
          return parseMealLookupPayload(payload);
        },
        {
          ttlMs: QUERY_TTL_MS,
          shouldCache: (result) => result.status === "found",
        },
      );

      if (entry.status === "invalid_id") {
        return {
          ok: false,
          error: {
            code: "INVALID_ID",
            message: "Invalid meal ID.",
          },
        };
      }

      if (entry.status === "not_found") {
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
        data: entry.meal,
      };
    } catch (error: unknown) {
      if (error instanceof MealDbRequestError) {
        return { ok: false, error: error.serviceError };
      }

      return {
        ok: false,
        error: {
          code: "INVALID_RESPONSE",
          message: "Unexpected failure while processing TheMealDB response.",
        },
      };
    }
  }

  function invalidateCache(prefix: string = CACHE_KEY_PREFIXES.root): number {
    return cache.invalidateByPrefix(prefix);
  }

  function invalidateMeal(id: unknown): boolean {
    const validId = parseMealId(id);
    if (validId === null) {
      return false;
    }

    return cache.invalidate(`${CACHE_KEY_PREFIXES.detail}${validId}`);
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

export function getCategories(
  options?: MealDbServiceOptions,
): Promise<ServiceResult<string[]>> {
  return createMealDbService(options).getCategories();
}

export function getAreas(
  options?: MealDbServiceOptions,
): Promise<ServiceResult<string[]>> {
  return createMealDbService(options).getAreas();
}

export function searchAndFilterMeals(
  input: SearchAndFilterInput,
  options?: MealDbServiceOptions,
): Promise<ServiceResult<SearchAndFilterResult>> {
  return createMealDbService(options).searchAndFilterMeals(input);
}

export function getMealById(
  id: unknown,
  options?: MealDbServiceOptions,
): Promise<ServiceResult<MealDetailDto, MealLookupErrorCode>> {
  return createMealDbService(options).getMealById(id);
}

export function invalidateMealDbCache(
  prefix?: string,
  options?: MealDbServiceOptions,
): number {
  return createMealDbService(options).invalidateCache(prefix);
}

export function invalidateMealById(
  id: unknown,
  options?: MealDbServiceOptions,
): boolean {
  return createMealDbService(options).invalidateMeal(id);
}
