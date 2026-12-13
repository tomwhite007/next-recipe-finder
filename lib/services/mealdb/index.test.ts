/** @jest-environment node */

import { ServerCache } from "@/lib/cache/serverCache";
import type { Meal, MealSummary } from "@/types/meal";
import {
  CACHE_KEY_PREFIXES,
  DEFAULT_FETCH_TIMEOUT_MS,
  DEFAULT_MEALDB_API_BASE_URL,
  METADATA_TTL_MS,
  QUERY_TTL_MS,
  createMealDbService,
  getAreas,
  getCategories,
  getMealById,
  invalidateMealById,
  invalidateMealDbCache,
  searchAndFilterMeals,
} from "./index";

interface JsonResponseOptions {
  status?: number;
  body?: unknown;
  rawText?: string;
}

function jsonResponse({
  status = 200,
  body,
  rawText,
}: JsonResponseOptions): Response {
  const payloadText = rawText ?? JSON.stringify(body);
  return new Response(payloadText, {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createFetchRouter(
  routes: Record<string, () => Promise<Response> | Response>,
): jest.Mock<ReturnType<typeof fetch>, Parameters<typeof fetch>> {
  return jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(
    async (input) => {
      const url = String(input);
      for (const [suffix, handler] of Object.entries(routes)) {
        if (url.endsWith(suffix)) {
          return handler();
        }
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  );
}

function makeRawMeal(overrides: Partial<Meal> = {}): Meal {
  return {
    idMeal: "52772",
    strMeal: "Teriyaki Chicken Casserole",
    strCategory: "Chicken",
    strArea: "Japanese",
    strInstructions: "1. Preheat oven.\n2. Bake until golden.",
    strMealThumb:
      "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
    strTags: "Meat, Casserole",
    strYoutube: "https://www.youtube.com/watch?v=4aZr5hZXP_s",
    strIngredient1: "Chicken",
    strIngredient2: "Soy Sauce",
    strMeasure1: "500g",
    strMeasure2: "3 tbsp",
    ...overrides,
  };
}

function makeSummary(overrides: Partial<MealSummary> = {}): MealSummary {
  return {
    idMeal: "52772",
    strMeal: "Teriyaki Chicken Casserole",
    strMealThumb:
      "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
    ...overrides,
  };
}

function createAbortError(name: "TimeoutError" | "AbortError"): Error {
  const error = new Error(name === "TimeoutError" ? "Timed out" : "Aborted");
  error.name = name;
  return error;
}

describe("TheMealDB service layer", () => {
  const originalBaseUrl = process.env.MEALDB_API_BASE_URL;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    delete process.env.MEALDB_API_BASE_URL;
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
    if (originalBaseUrl === undefined) {
      delete process.env.MEALDB_API_BASE_URL;
    } else {
      process.env.MEALDB_API_BASE_URL = originalBaseUrl;
    }
    delete globalThis.__recipeFinderServerCache;
  });

  describe("configuration validation", () => {
    it.each([0, -100, Number.NaN, Number.POSITIVE_INFINITY])(
      "throws RangeError when timeoutMs is %p",
      (invalidTimeout) => {
        expect(() =>
          createMealDbService({ timeoutMs: invalidTimeout }),
        ).toThrow(RangeError);
      },
    );

    it("uses DEFAULT_MEALDB_API_BASE_URL when MEALDB_API_BASE_URL is unset or whitespace", async () => {
      process.env.MEALDB_API_BASE_URL = "   ";
      const fetchFn = createFetchRouter({
        "list.php?c=list": () =>
          jsonResponse({ body: { meals: [{ strCategory: "Beef" }] } }),
      });

      const service = createMealDbService({
        cache: new ServerCache(),
        fetchFn,
      });

      expect(await service.getCategories()).toEqual({
        ok: true,
        data: ["Beef"],
      });
      expect(fetchFn).toHaveBeenCalledWith(
        `${DEFAULT_MEALDB_API_BASE_URL}/list.php?c=list`,
        expect.objectContaining({
          method: "GET",
          headers: { Accept: "application/json" },
          signal: expect.any(AbortSignal),
        }),
      );
    });

    it("resolves MEALDB_API_BASE_URL dynamically and trims trailing slashes", async () => {
      process.env.MEALDB_API_BASE_URL = "http://127.0.0.1:4100/api/json/v1/1///";
      const fetchFn = createFetchRouter({
        "list.php?a=list": () =>
          jsonResponse({ body: { meals: [{ strArea: "British" }] } }),
      });

      const service = createMealDbService({
        cache: new ServerCache(),
        fetchFn,
      });

      expect(await service.getAreas()).toEqual({
        ok: true,
        data: ["British"],
      });
      expect(fetchFn).toHaveBeenCalledWith(
        "http://127.0.0.1:4100/api/json/v1/1/list.php?a=list",
        expect.anything(),
      );
    });

    it.each([
      "not-a-valid-url",
      "ftp://www.themealdb.com/api/json/v1/1",
      "https://user:secret@www.themealdb.com/api/json/v1/1",
      "https://www.themealdb.com/api/json/v1/1?foo=bar",
      "https://www.themealdb.com/api/json/v1/1#section",
    ])(
      "returns CONFIG_ERROR without calling fetch or logging secrets for invalid baseUrl %p",
      async (invalidBaseUrl) => {
        process.env.MEALDB_API_BASE_URL = invalidBaseUrl;
        const fetchFn = jest.fn<
          ReturnType<typeof fetch>,
          Parameters<typeof fetch>
        >();

        const service = createMealDbService({
          cache: new ServerCache(),
          fetchFn,
        });

        const result = await service.getCategories();
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.code).toBe("CONFIG_ERROR");
        }
        expect(fetchFn).not.toHaveBeenCalled();
        expect(errorSpy).toHaveBeenCalledWith("[mealdb] Upstream request failed", {
          service: "mealdb",
          code: "CONFIG_ERROR",
          endpoint: "list.php",
        });
        expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("secret");
      },
    );
  });

  describe("getCategories and getAreas", () => {
    it("deduplicates, trims, sorts deterministically in UK English, and caches for 24 hours", async () => {
      const cache = new ServerCache();
      const fetchFn = createFetchRouter({
        "list.php?c=list": () =>
          jsonResponse({
            body: {
              meals: [
                { strCategory: "Seafood" },
                { strCategory: "  Beef  " },
                { strCategory: "beef" },
                { strCategory: "   " },
                { strCategory: null },
                {},
                { strCategory: "Chicken" },
              ],
            },
          }),
        "list.php?a=list": () =>
          jsonResponse({
            body: {
              meals: [
                { strArea: "Japanese" },
                { strArea: "British" },
                { strArea: "british" },
                { strArea: "Italian" },
              ],
            },
          }),
      });

      const service = createMealDbService({ cache, fetchFn });

      expect(await service.getCategories()).toEqual({
        ok: true,
        data: ["Beef", "Chicken", "Seafood"],
      });
      expect(await service.getCategories()).toEqual({
        ok: true,
        data: ["Beef", "Chicken", "Seafood"],
      });
      expect(await service.getAreas()).toEqual({
        ok: true,
        data: ["British", "Italian", "Japanese"],
      });
      expect(await service.getAreas()).toEqual({
        ok: true,
        data: ["British", "Italian", "Japanese"],
      });
      expect(fetchFn).toHaveBeenCalledTimes(2);

      jest.advanceTimersByTime(METADATA_TTL_MS + 1);
      await service.getCategories();
      await service.getAreas();
      expect(fetchFn).toHaveBeenCalledTimes(4);
    });

    it("treats null metadata lists as [] without caching them", async () => {
      const cache = new ServerCache();
      const fetchFn = jest
        .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
        .mockResolvedValueOnce(jsonResponse({ body: { meals: null } }))
        .mockResolvedValueOnce(jsonResponse({ body: { meals: null } }))
        .mockResolvedValueOnce(
          jsonResponse({ body: { meals: [{ strCategory: "Vegan" }] } }),
        );

      const service = createMealDbService({ cache, fetchFn });

      expect(await service.getCategories()).toEqual({ ok: true, data: [] });
      expect(await service.getAreas()).toEqual({ ok: true, data: [] });
      expect(cache.getStats().size).toBe(0);
      expect(await service.getCategories()).toEqual({
        ok: true,
        data: ["Vegan"],
      });
      expect(cache.getStats().size).toBe(1);
    });

    it.each<[string, () => Promise<Response>, "TIMEOUT" | "NETWORK_ERROR" | "UPSTREAM_ERROR" | "INVALID_RESPONSE", "warn" | "error"]>([
      [
        "HTTP 503",
        () => Promise.resolve(jsonResponse({ status: 503, body: {} })),
        "UPSTREAM_ERROR",
        "warn",
      ],
      [
        "network error",
        () => Promise.reject(new TypeError("Socket hang up")),
        "NETWORK_ERROR",
        "error",
      ],
      [
        "TimeoutError",
        () => Promise.reject(createAbortError("TimeoutError")),
        "TIMEOUT",
        "warn",
      ],
      [
        "AbortError",
        () => Promise.reject(createAbortError("AbortError")),
        "TIMEOUT",
        "warn",
      ],
      [
        "response.json() TimeoutError",
        () =>
          Promise.resolve({
            ok: true,
            status: 200,
            json: async () => {
              throw createAbortError("TimeoutError");
            },
          } as unknown as Response),
        "TIMEOUT",
        "warn",
      ],
      [
        "malformed JSON",
        () => Promise.resolve(jsonResponse({ rawText: "{not-json" })),
        "INVALID_RESPONSE",
        "error",
      ],
      [
        "missing meals key",
        () => Promise.resolve(jsonResponse({ body: { wrong: [] } })),
        "INVALID_RESPONSE",
        "error",
      ],
      [
        "non-object payload",
        () => Promise.resolve(jsonResponse({ body: ["not-an-object"] })),
        "INVALID_RESPONSE",
        "error",
      ],
      [
        "non-array meals",
        () => Promise.resolve(jsonResponse({ body: { meals: "unexpected" } })),
        "INVALID_RESPONSE",
        "error",
      ],
      [
        "invalid category items",
        () =>
          Promise.resolve(
            jsonResponse({ body: { meals: [{ strCategory: 123 }] } }),
          ),
        "INVALID_RESPONSE",
        "error",
      ],
    ])(
      "maps %s cleanly without caching and emits structured %s log",
      async (_label, responseFactory, expectedCode, logLevel) => {
        const cache = new ServerCache();
        const fetchFn = jest.fn<
          ReturnType<typeof fetch>,
          Parameters<typeof fetch>
        >(() => responseFactory());
        const service = createMealDbService({ cache, fetchFn });

        const result = await service.getCategories();
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.code).toBe(expectedCode);
        }
        expect(cache.getStats().size).toBe(0);

        const spy = logLevel === "warn" ? warnSpy : errorSpy;
        expect(spy).toHaveBeenCalledWith(
          "[mealdb] Upstream request failed",
          expect.objectContaining({
            service: "mealdb",
            code: expectedCode,
            endpoint: "list.php",
          }),
        );
      },
    );
  });

  describe("searchAndFilterMeals", () => {
    it("short-circuits empty search and empty filters with zero HTTP calls", async () => {
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >();
      const service = createMealDbService({
        cache: new ServerCache(),
        fetchFn,
      });

      expect(
        await service.searchAndFilterMeals({
          search: "   ",
          categories: ["  "],
          areas: [],
        }),
      ).toEqual({
        ok: true,
        data: { meals: [], appliedCategories: [], appliedAreas: [] },
      });
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it("executes search-only queries via search.php, caches lean records, and strips unused detail fields", async () => {
      const cache = new ServerCache();
      const fetchFn = createFetchRouter({
        "search.php?s=Chicken": () =>
          jsonResponse({
            body: {
              meals: [
                {
                  idMeal: "52795",
                  strMeal: "Chicken Handi",
                  strCategory: null,
                  strArea: undefined,
                  strCountry: null,
                  strInstructions: "Cook in a handi.",
                  strMealThumb: null,
                  strTags: "Spicy",
                  strYoutube: "https://www.youtube.com/watch?v=123",
                  strIngredient1: "Chicken",
                  strMeasure1: "500g",
                  strMealAlternate: null,
                  strSource: "https://example.com",
                  dateModified: "2026-06-26 19:28:54",
                },
                makeRawMeal({
                  idMeal: "52772",
                  strMeal: "Apple Frangipan Tart",
                  strCategory: "Dessert",
                  strArea: "British",
                }),
              ],
            },
          }),
      });

      const service = createMealDbService({ cache, fetchFn });

      const first = await service.searchAndFilterMeals({ search: "  Chicken " });
      const second = await service.searchAndFilterMeals({ search: "CHICKEN" });

      expect(first).toEqual({
        ok: true,
        data: {
          meals: [
            {
              id: "52772",
              name: "Apple Frangipan Tart",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: "Dessert",
              area: "British",
            },
            {
              id: "52795",
              name: "Chicken Handi",
              thumbnail: null,
              category: null,
              area: null,
            },
          ],
          appliedCategories: [],
          appliedAreas: [],
        },
      });
      expect(second).toEqual(first);
      expect(fetchFn).toHaveBeenCalledTimes(1);

      const cachedSearchMeals = cache.get<Record<string, unknown>[]>(
        `${CACHE_KEY_PREFIXES.search}chicken`,
      );
      expect(cachedSearchMeals).toBeDefined();
      for (const strippedKey of [
        "strInstructions",
        "strTags",
        "strYoutube",
        "strIngredient1",
        "strMeasure1",
        "strMealAlternate",
        "strSource",
        "dateModified",
      ]) {
        expect(cachedSearchMeals?.[0]).not.toHaveProperty(strippedKey);
      }
    });

    it("does not cache null search results", async () => {
      const cache = new ServerCache();
      const fetchFn = jest
        .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
        .mockResolvedValueOnce(jsonResponse({ body: { meals: null } }))
        .mockResolvedValueOnce(
          jsonResponse({ body: { meals: [makeRawMeal()] } }),
        );

      const service = createMealDbService({ cache, fetchFn });

      expect(
        await service.searchAndFilterMeals({ search: "nonexistent" }),
      ).toEqual({
        ok: true,
        data: { meals: [], appliedCategories: [], appliedAreas: [] },
      });
      expect(cache.getStats().size).toBe(0);

      const second = await service.searchAndFilterMeals({
        search: "nonexistent",
      });
      expect(second.ok).toBe(true);
      if (second.ok) {
        expect(second.data.meals).toHaveLength(1);
      }
      expect(fetchFn).toHaveBeenCalledTimes(2);
    });

    it("executes search + filters via search.php and raw cache reuse without filter.php or lookup.php", async () => {
      const cache = new ServerCache();
      const fetchFn = createFetchRouter({
        "list.php?c=list": () =>
          jsonResponse({
            body: {
              meals: [
                { strCategory: "Chicken" },
                { strCategory: "Seafood" },
                { strCategory: "Beef" },
              ],
            },
          }),
        "list.php?a=list": () =>
          jsonResponse({
            body: {
              meals: [{ strArea: "Japanese" }, { strArea: "Italian" }],
            },
          }),
        "search.php?s=chicken": () =>
          jsonResponse({
            body: {
              meals: [
                makeRawMeal({
                  idMeal: "1",
                  strMeal: "Teriyaki Chicken",
                  strCategory: "Chicken",
                  strArea: "Japanese",
                }),
                makeRawMeal({
                  idMeal: "2",
                  strMeal: "Chicken Alfredo",
                  strCategory: "Chicken",
                  strArea: "Italian",
                }),
                makeRawMeal({
                  idMeal: "3",
                  strMeal: "Beef Ramen",
                  strCategory: "Beef",
                  strArea: "Japanese",
                }),
              ],
            },
          }),
      });

      const service = createMealDbService({ cache, fetchFn });

      const first = await service.searchAndFilterMeals({
        search: "chicken",
        categories: ["chicken", "seafood"],
        areas: ["japanese"],
      });

      expect(first).toEqual({
        ok: true,
        data: {
          meals: [
            {
              id: "1",
              name: "Teriyaki Chicken",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: "Chicken",
              area: "Japanese",
            },
          ],
          appliedCategories: ["Chicken", "Seafood"],
          appliedAreas: ["Japanese"],
        },
      });

      const second = await service.searchAndFilterMeals({
        search: "CHICKEN",
        categories: ["chicken"],
        areas: ["italian"],
      });

      expect(second).toEqual({
        ok: true,
        data: {
          meals: [
            {
              id: "2",
              name: "Chicken Alfredo",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: "Chicken",
              area: "Italian",
            },
          ],
          appliedCategories: ["Chicken"],
          appliedAreas: ["Italian"],
        },
      });

      expect(fetchFn).toHaveBeenCalledTimes(3);
      for (const [url] of fetchFn.mock.calls) {
        expect(String(url)).not.toContain("filter.php");
        expect(String(url)).not.toContain("lookup.php");
      }
    });

    it("combines filter-only queries in parallel (OR within group, AND across groups), deduplicates, sorts, and reuses caches", async () => {
      const cache = new ServerCache();
      const fetchFn = createFetchRouter({
        "list.php?c=list": () =>
          jsonResponse({
            body: {
              meals: [
                { strCategory: "Beef" },
                { strCategory: "Chicken" },
                { strCategory: "Dessert" },
              ],
            },
          }),
        "list.php?a=list": () =>
          jsonResponse({
            body: {
              meals: [{ strArea: "British" }, { strArea: "Italian" }],
            },
          }),
        "filter.php?c=Beef": () =>
          jsonResponse({
            body: {
              meals: [
                makeSummary({ idMeal: "10", strMeal: "Beef Wellington" }),
                makeSummary({ idMeal: "20", strMeal: "Cottage Pie" }),
              ],
            },
          }),
        "filter.php?c=Chicken": () =>
          jsonResponse({
            body: {
              meals: [
                makeSummary({ idMeal: "30", strMeal: "Chicken Pie" }),
                makeSummary({ idMeal: "10", strMeal: "Beef Wellington" }),
              ],
            },
          }),
        "filter.php?a=British": () =>
          jsonResponse({
            body: {
              meals: [
                makeSummary({ idMeal: "30", strMeal: "Chicken Pie" }),
                makeSummary({ idMeal: "20", strMeal: "Cottage Pie" }),
              ],
            },
          }),
      });

      const service = createMealDbService({ cache, fetchFn });

      const result = await service.searchAndFilterMeals({
        categories: ["beef", "chicken"],
        areas: ["british"],
      });

      expect(result).toEqual({
        ok: true,
        data: {
          meals: [
            {
              id: "30",
              name: "Chicken Pie",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: null,
              area: null,
            },
            {
              id: "20",
              name: "Cottage Pie",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: null,
              area: null,
            },
          ],
          appliedCategories: ["Beef", "Chicken"],
          appliedAreas: ["British"],
        },
      });
      expect(fetchFn).toHaveBeenCalledTimes(5);

      const second = await service.searchAndFilterMeals({
        categories: ["Chicken"],
      });
      expect(second.ok).toBe(true);
      expect(fetchFn).toHaveBeenCalledTimes(5);
    });

    it("fails closed when one parallel filter.php request fails while allowing sibling responses to cache", async () => {
      const cache = new ServerCache();
      const fetchFn = createFetchRouter({
        "list.php?c=list": () =>
          jsonResponse({
            body: {
              meals: [{ strCategory: "Beef" }, { strCategory: "Chicken" }],
            },
          }),
        "filter.php?c=Beef": () =>
          jsonResponse({
            body: { meals: [makeSummary({ idMeal: "10", strMeal: "Stew" })] },
          }),
        "filter.php?c=Chicken": () => jsonResponse({ status: 500, body: {} }),
      });

      const service = createMealDbService({ cache, fetchFn });

      const result = await service.searchAndFilterMeals({
        categories: ["Beef", "Chicken"],
      });

      expect(result).toEqual({
        ok: false,
        error: {
          code: "UPSTREAM_ERROR",
          message: "TheMealDB returned HTTP 500.",
          status: 500,
        },
      });
      expect(cache.get(`${CACHE_KEY_PREFIXES.filterCategory}beef`)).toBeDefined();
      expect(
        cache.get(`${CACHE_KEY_PREFIXES.filterCategory}chicken`),
      ).toBeUndefined();
    });

    it("drops unrecognised values from mixed OR groups and short-circuits zero-match groups", async () => {
      const cache = new ServerCache();
      const fetchFn = createFetchRouter({
        "list.php?c=list": () =>
          jsonResponse({
            body: {
              meals: [{ strCategory: "Beef" }, { strCategory: "Chicken" }],
            },
          }),
        "list.php?a=list": () =>
          jsonResponse({
            body: {
              meals: [{ strArea: "Italian" }, { strArea: "British" }],
            },
          }),
        "filter.php?c=Beef": () =>
          jsonResponse({
            body: {
              meals: [makeSummary({ idMeal: "1", strMeal: "Beef Stew" })],
            },
          }),
      });

      const service = createMealDbService({ cache, fetchFn });

      const mixedResult = await service.searchAndFilterMeals({
        categories: ["beef", "unknown"],
      });
      expect(mixedResult).toEqual({
        ok: true,
        data: {
          meals: [
            {
              id: "1",
              name: "Beef Stew",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: null,
              area: null,
            },
          ],
          appliedCategories: ["Beef"],
          appliedAreas: [],
        },
      });
      expect(fetchFn).toHaveBeenCalledTimes(2);
      expect(
        cache.get(`${CACHE_KEY_PREFIXES.filterCategory}unknown`),
      ).toBeUndefined();

      const callsBeforeShortCircuit = fetchFn.mock.calls.length;

      expect(
        await service.searchAndFilterMeals({
          categories: ["yyy"],
          areas: ["xxx"],
        }),
      ).toEqual({
        ok: true,
        data: { meals: [], appliedCategories: [], appliedAreas: [] },
      });

      expect(
        await service.searchAndFilterMeals({
          categories: ["yyy"],
          areas: ["italian"],
        }),
      ).toEqual({
        ok: true,
        data: { meals: [], appliedCategories: [], appliedAreas: ["Italian"] },
      });

      expect(
        await service.searchAndFilterMeals({
          search: "chicken",
          categories: ["yyy"],
        }),
      ).toEqual({
        ok: true,
        data: { meals: [], appliedCategories: [], appliedAreas: [] },
      });

      // Only list.php?a=list was fetched once during the zero-match short-circuit checks
      expect(fetchFn).toHaveBeenCalledTimes(callsBeforeShortCircuit + 1);
      for (const [url] of fetchFn.mock.calls.slice(callsBeforeShortCircuit)) {
        expect(String(url)).toContain("list.php?a=list");
      }
    });

    it("resolves strArea demonyms to strCountry targets cleanly on cold cache and after LRU eviction (H1)", async () => {
      const cache = new ServerCache({ maxEntries: 2 });
      const fetchFn = createFetchRouter({
        "list.php?a=list": () =>
          jsonResponse({
            body: {
              meals: [
                { strArea: "Belgian", strCountry: "Belgium" },
                { strArea: "Channel Islander", strCountry: "Guernsey" },
                { strArea: "Channel Islander", strCountry: "Jersey" },
              ],
            },
          }),
        "filter.php?a=Belgium": () =>
          jsonResponse({
            body: {
              meals: [
                makeSummary({
                  idMeal: "53466",
                  strMeal: "Belgian Waterzooi Chicken",
                  strArea: null,
                  strCountry: "Belgium",
                }),
              ],
            },
          }),
        "filter.php?a=Guernsey": () =>
          jsonResponse({
            body: {
              meals: [
                makeSummary({
                  idMeal: "53100",
                  strMeal: "Guernsey Bean Jar",
                  strArea: null,
                  strCountry: "Guernsey",
                }),
              ],
            },
          }),
        "filter.php?a=Jersey": () =>
          jsonResponse({
            body: {
              meals: [
                makeSummary({
                  idMeal: "53100",
                  strMeal: "Guernsey Bean Jar",
                  strArea: null,
                  strCountry: "Guernsey",
                }),
                makeSummary({
                  idMeal: "53101",
                  strMeal: "Jersey Wonders",
                  strArea: null,
                  strCountry: "Jersey",
                }),
              ],
            },
          }),
        "search.php?s=chicken": () =>
          jsonResponse({
            body: {
              meals: [
                makeRawMeal({
                  idMeal: "53466",
                  strMeal: " Belgian Waterzooi Chicken",
                  strCategory: "Chicken",
                  strArea: null,
                  strCountry: "Belgium",
                }),
                makeRawMeal({
                  idMeal: "52772",
                  strMeal: "Teriyaki Chicken Casserole",
                  strCategory: "Chicken",
                  strArea: "Japanese",
                  strCountry: "Japan",
                }),
              ],
            },
          }),
      });

      const service = createMealDbService({ cache, fetchFn });

      // Cold cache filter-only demonym resolution
      const filterResult = await service.searchAndFilterMeals({
        areas: ["belgian", "channel islander"],
      });
      expect(filterResult).toEqual({
        ok: true,
        data: {
          meals: [
            {
              id: "53466",
              name: "Belgian Waterzooi Chicken",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: null,
              area: "Belgium",
            },
            {
              id: "53100",
              name: "Guernsey Bean Jar",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: null,
              area: "Guernsey",
            },
            {
              id: "53101",
              name: "Jersey Wonders",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: null,
              area: "Jersey",
            },
          ],
          appliedCategories: [],
          appliedAreas: ["Belgian", "Channel Islander"],
        },
      });

      // Evict areas metadata under small LRU cap and verify search + demonym re-fetches metadata safely
      expect(cache.get(CACHE_KEY_PREFIXES.areas)).toBeUndefined();

      const searchWithArea = await service.searchAndFilterMeals({
        search: "chicken",
        areas: ["belgian"],
      });
      expect(searchWithArea).toEqual({
        ok: true,
        data: {
          meals: [
            {
              id: "53466",
              name: "Belgian Waterzooi Chicken",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: "Chicken",
              area: "Belgium",
            },
          ],
          appliedCategories: [],
          appliedAreas: ["Belgian"],
        },
      });
    });

    it("surfaces metadata, search, and area filter outages cleanly without logging raw search queries", async () => {
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async () => jsonResponse({ status: 502, body: {} }));
      const service = createMealDbService({
        cache: new ServerCache(),
        fetchFn,
      });

      expect(
        await service.searchAndFilterMeals({ categories: ["Beef"] }),
      ).toEqual({
        ok: false,
        error: {
          code: "UPSTREAM_ERROR",
          message: "TheMealDB returned HTTP 502.",
          status: 502,
        },
      });

      expect(
        await service.searchAndFilterMeals({ areas: ["Italian"] }),
      ).toEqual({
        ok: false,
        error: {
          code: "UPSTREAM_ERROR",
          message: "TheMealDB returned HTTP 502.",
          status: 502,
        },
      });

      expect(
        await service.searchAndFilterMeals({ search: "my-private-query" }),
      ).toEqual({
        ok: false,
        error: {
          code: "UPSTREAM_ERROR",
          message: "TheMealDB returned HTTP 502.",
          status: 502,
        },
      });

      expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(
        "my-private-query",
      );

      const areaFilterFailureService = createMealDbService({
        cache: new ServerCache(),
        fetchFn: createFetchRouter({
          "list.php?a=list": () =>
            jsonResponse({ body: { meals: [{ strArea: "Italian" }] } }),
          "filter.php?a=Italian": () => jsonResponse({ status: 503, body: {} }),
        }),
      });
      expect(
        await areaFilterFailureService.searchAndFilterMeals({
          areas: ["Italian"],
        }),
      ).toEqual({
        ok: false,
        error: {
          code: "UPSTREAM_ERROR",
          message: "TheMealDB returned HTTP 503.",
          status: 503,
        },
      });
    });

    it("handles null and malformed filter summary and search payloads", async () => {
      const cache = new ServerCache();
      const emptyFilterService = createMealDbService({
        cache,
        fetchFn: createFetchRouter({
          "list.php?c=list": () =>
            jsonResponse({ body: { meals: [{ strCategory: "Beef" }] } }),
          "filter.php?c=Beef": () => jsonResponse({ body: { meals: null } }),
        }),
      });

      expect(
        await emptyFilterService.searchAndFilterMeals({ categories: ["Beef"] }),
      ).toEqual({
        ok: true,
        data: { meals: [], appliedCategories: ["Beef"], appliedAreas: [] },
      });
      expect(cache.get(`${CACHE_KEY_PREFIXES.filterCategory}beef`)).toBeUndefined();

      for (const badBody of [
        { meals: "not-an-array" },
        { meals: [{ idMeal: "", strMeal: "Broken" }] },
      ]) {
        const badFilterService = createMealDbService({
          cache: new ServerCache(),
          fetchFn: createFetchRouter({
            "list.php?c=list": () =>
              jsonResponse({ body: { meals: [{ strCategory: "Beef" }] } }),
            "filter.php?c=Beef": () => jsonResponse({ body: badBody }),
          }),
        });
        const res = await badFilterService.searchAndFilterMeals({
          categories: ["Beef"],
        });
        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.error.code).toBe("INVALID_RESPONSE");
        }
      }

      for (const badSearchBody of [
        { meals: "not-an-array" },
        { meals: [{ idMeal: "52772", strMeal: 123 }] },
      ]) {
        const badSearchService = createMealDbService({
          cache: new ServerCache(),
          fetchFn: createFetchRouter({
            "search.php?s=chicken": () => jsonResponse({ body: badSearchBody }),
          }),
        });
        const res = await badSearchService.searchAndFilterMeals({
          search: "chicken",
        });
        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.error.code).toBe("INVALID_RESPONSE");
        }
      }
    });

    it("handles blank/duplicate metadata entries and empty allowlists cleanly", async () => {
      const cache = new ServerCache();
      const fetchFn = createFetchRouter({
        "list.php?c=list": () => jsonResponse({ body: { meals: null } }),
        "list.php?a=list": () =>
          jsonResponse({
            body: {
              meals: [
                { strArea: null, strCountry: "Ignored" },
                { strArea: "   ", strCountry: "Ignored" },
                { strArea: "Belgian", strCountry: "  " },
                { strArea: "Belgian", strCountry: "Belgium" },
                { strArea: "Belgian", strCountry: "belgium" },
              ],
            },
          }),
        "filter.php?a=Belgium": () =>
          jsonResponse({
            body: {
              meals: [
                makeSummary({ idMeal: "53466", strMeal: "Belgian Waterzooi" }),
              ],
            },
          }),
      });

      const service = createMealDbService({ cache, fetchFn });

      expect(
        await service.searchAndFilterMeals({ categories: ["Chicken"] }),
      ).toEqual({
        ok: true,
        data: { meals: [], appliedCategories: [], appliedAreas: [] },
      });

      const areaResult = await service.searchAndFilterMeals({
        areas: ["Belgian"],
      });
      expect(areaResult.ok).toBe(true);
      if (areaResult.ok) {
        expect(areaResult.data.meals.map((meal) => meal.id)).toEqual(["53466"]);
      }
    });
  });

  describe("getMealById", () => {
    it("validates IDs before calling fetch or cache", async () => {
      const cache = new ServerCache();
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >();

      const service = createMealDbService({ cache, fetchFn });

      for (const invalidId of [
        "",
        "5309988xxx",
        "123456789012345678901",
        12345,
        null,
        undefined,
      ]) {
        expect(await service.getMealById(invalidId)).toEqual({
          ok: false,
          error: { code: "INVALID_ID", message: "Invalid meal ID." },
        });
      }

      expect(fetchFn).not.toHaveBeenCalled();
      expect(cache.getStats().misses).toBe(0);
    });

    it("returns parsed MealDetailDto with dynamic 1..N ingredients and caches for 5 minutes", async () => {
      const cache = new ServerCache();
      const fetchFn = createFetchRouter({
        "lookup.php?i=52951": () =>
          jsonResponse({
            body: {
              meals: [
                {
                  idMeal: "52951",
                  strMeal: "Dynamic Ingredient Dish",
                  strCategory: "Chicken",
                  strArea: "Chinese",
                  strInstructions: "Stir fry.",
                  strMealThumb:
                    "https://www.themealdb.com/images/media/meals/1529444830.jpg",
                  strTags: null,
                  strYoutube: "http://insecure.example/watch?v=1",
                  strIngredient1: "Chicken",
                  strIngredient10: "Garlic",
                  strIngredient2: "Soy Sauce",
                  strIngredient21: "Sesame Oil",
                  strIngredient22: "Scallions",
                  strIngredient23: "",
                  strMeasure1: "500g",
                  strMeasure10: " ",
                  strMeasure2: "2 tbsp",
                  strMeasure21: "1 tsp",
                  strMeasure22: "2 sliced",
                  strMeasure23: "1 tsp",
                },
              ],
            },
          }),
      });

      const service = createMealDbService({ cache, fetchFn });

      const first = await service.getMealById("52951");
      const second = await service.getMealById("52951");

      expect(first).toEqual({
        ok: true,
        data: {
          id: "52951",
          name: "Dynamic Ingredient Dish",
          category: "Chicken",
          area: "Chinese",
          thumbnail:
            "https://www.themealdb.com/images/media/meals/1529444830.jpg",
          instructions: ["Stir fry."],
          ingredients: [
            { ingredient: "Chicken", measure: "500g" },
            { ingredient: "Soy Sauce", measure: "2 tbsp" },
            { ingredient: "Garlic", measure: "" },
            { ingredient: "Sesame Oil", measure: "1 tsp" },
            { ingredient: "Scallions", measure: "2 sliced" },
          ],
          tags: [],
          youtubeUrl: null,
        },
      });
      expect(second).toEqual(first);
      expect(fetchFn).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(QUERY_TTL_MS + 1);
      await service.getMealById("52951");
      expect(fetchFn).toHaveBeenCalledTimes(2);
    });

    it("maps string meals ('Invalid ID'), null, [], and malformed lookup payloads without caching", async () => {
      const cache = new ServerCache();
      const fetchFn = jest
        .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
        .mockResolvedValueOnce(jsonResponse({ body: { meals: "Invalid ID" } }))
        .mockResolvedValueOnce(jsonResponse({ body: { meals: null } }))
        .mockResolvedValueOnce(jsonResponse({ body: { meals: [] } }))
        .mockResolvedValueOnce(jsonResponse({ body: { meals: 42 } }))
        .mockResolvedValueOnce(
          jsonResponse({
            body: { meals: [{ ...makeRawMeal(), strIngredient10: 42 }] },
          }),
        )
        .mockResolvedValueOnce(
          jsonResponse({
            body: {
              meals: [{ ...makeRawMeal(), strMeasure21: { amount: 1 } }],
            },
          }),
        );

      const service = createMealDbService({ cache, fetchFn });

      expect(await service.getMealById("99999999")).toEqual({
        ok: false,
        error: { code: "INVALID_ID", message: "Invalid meal ID." },
      });
      expect(await service.getMealById("99999999")).toEqual({
        ok: false,
        error: { code: "NOT_FOUND", message: "Meal not found." },
      });
      expect(await service.getMealById("99999999")).toEqual({
        ok: false,
        error: { code: "NOT_FOUND", message: "Meal not found." },
      });

      for (let i = 0; i < 3; i++) {
        const invalid = await service.getMealById("99999999");
        expect(invalid.ok).toBe(false);
        if (!invalid.ok) {
          expect(invalid.error.code).toBe("INVALID_RESPONSE");
        }
      }

      expect(cache.getStats().size).toBe(0);
    });

    it("maps upstream errors on lookup via toServiceResult without caching", async () => {
      const cache = new ServerCache();
      const fetchFn = jest
        .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
        .mockRejectedValueOnce(createAbortError("TimeoutError"))
        .mockRejectedValueOnce(new Error("ECONNRESET"))
        .mockResolvedValueOnce(jsonResponse({ status: 429, body: {} }))
        .mockResolvedValueOnce(jsonResponse({ rawText: "not json" }));

      const service = createMealDbService({ cache, fetchFn });

      const results = [
        await service.getMealById("52772"),
        await service.getMealById("52772"),
        await service.getMealById("52772"),
        await service.getMealById("52772"),
      ];

      expect(results.map((r) => (r.ok ? "OK" : r.error.code))).toEqual([
        "TIMEOUT",
        "NETWORK_ERROR",
        "UPSTREAM_ERROR",
        "INVALID_RESPONSE",
      ]);
      expect(cache.getStats().size).toBe(0);
    });

    it("handles unexpected non-MealDbRequestError exceptions in toServiceResult and getMealById", async () => {
      const cache = new ServerCache();
      jest.spyOn(cache, "getOrSet").mockRejectedValue(new Error("boom"));

      const service = createMealDbService({ cache });

      expect(await service.getCategories()).toEqual({
        ok: false,
        error: {
          code: "INVALID_RESPONSE",
          message: "Unexpected failure while processing TheMealDB response.",
        },
      });
      expect(await service.getMealById("52772")).toEqual({
        ok: false,
        error: {
          code: "INVALID_RESPONSE",
          message: "Unexpected failure while processing TheMealDB response.",
        },
      });
    });
  });

  describe("cache invalidation and top-level helpers", () => {
    it("invalidates mealdb keys by prefix and removes single meals", async () => {
      const cache = new ServerCache();
      cache.set("other:feature", "keep-me", 60_000);
      cache.set(CACHE_KEY_PREFIXES.categories, ["Beef"], 60_000);
      cache.set(`${CACHE_KEY_PREFIXES.filterCategory}beef`, [], 60_000);
      cache.set(`${CACHE_KEY_PREFIXES.filterCategory}chicken`, [], 60_000);
      cache.set(`${CACHE_KEY_PREFIXES.detail}52772`, { id: "52772" }, 60_000);

      const service = createMealDbService({ cache });

      expect(await service.invalidateMeal("bad-id")).toBe(false);
      expect(await service.invalidateMeal("52772")).toBe(true);
      expect(await service.invalidateMeal("52772")).toBe(false);
      expect(cache.get(`${CACHE_KEY_PREFIXES.detail}52772`)).toBeUndefined();

      expect(
        await service.invalidateCache(CACHE_KEY_PREFIXES.filterCategory),
      ).toBe(2);
      expect(cache.get(CACHE_KEY_PREFIXES.categories)).toEqual(["Beef"]);
      expect(await service.invalidateCache()).toBe(1);
      expect(cache.get("other:feature")).toBe("keep-me");
    });

    it("reuses the module-level default service when options are omitted and honours explicit options", async () => {
      expect(DEFAULT_FETCH_TIMEOUT_MS).toBe(8_000);

      const originalFetch = globalThis.fetch;
      const defaultFetch = createFetchRouter({
        "list.php?c=list": () =>
          jsonResponse({ body: { meals: [{ strCategory: "Seafood" }] } }),
        "list.php?a=list": () =>
          jsonResponse({ body: { meals: [{ strArea: "Greek" }] } }),
        "search.php?s=lamb": () =>
          jsonResponse({
            body: {
              meals: [
                makeRawMeal({
                  idMeal: "52800",
                  strMeal: "Greek Lamb",
                  strCategory: "Lamb",
                  strArea: "Greek",
                }),
              ],
            },
          }),
        "lookup.php?i=52800": () =>
          jsonResponse({
            body: {
              meals: [
                makeRawMeal({
                  idMeal: "52800",
                  strMeal: "Greek Lamb",
                  strCategory: "Lamb",
                  strArea: "Greek",
                }),
              ],
            },
          }),
      });
      globalThis.fetch = defaultFetch;

      try {
        expect(await getCategories()).toEqual({ ok: true, data: ["Seafood"] });
        expect(await getAreas()).toEqual({ ok: true, data: ["Greek"] });
        expect((await searchAndFilterMeals({ search: "lamb" })).ok).toBe(true);
        expect((await getMealById("52800")).ok).toBe(true);
        expect(await invalidateMealById("52800")).toBe(true);
        expect(await invalidateMealDbCache()).toBe(3);

        const isolatedOptions = {
          cache: new ServerCache(),
          fetchFn: defaultFetch,
        };
        expect(await getCategories(isolatedOptions)).toEqual({
          ok: true,
          data: ["Seafood"],
        });
        expect(await invalidateMealDbCache(undefined, isolatedOptions)).toBe(1);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
