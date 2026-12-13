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
} from "./mealdb";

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

function makeRawMeal(overrides: Partial<Meal> = {}): Meal {
  return {
    idMeal: "52772",
    strMeal: "Teriyaki Chicken Casserole",
    strCategory: "Chicken",
    strArea: "Japanese",
    strInstructions: "1. Preheat oven.\n2. Bake until golden.",
    strMealThumb: "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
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
    strMealThumb: "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
    ...overrides,
  };
}

function createAbortDomException(name: "TimeoutError" | "AbortError"): Error {
  const error = new Error(name === "TimeoutError" ? "Timed out" : "Aborted");
  error.name = name;
  return error;
}

describe("TheMealDB service layer", () => {
  const originalBaseUrl = process.env.MEALDB_API_BASE_URL;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    delete process.env.MEALDB_API_BASE_URL;
  });

  afterEach(() => {
    jest.useRealTimers();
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
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async () =>
        jsonResponse({ body: { meals: [{ strCategory: "Beef" }] } }),
      );

      const service = createMealDbService({
        cache: new ServerCache(),
        fetchFn,
      });

      const result = await service.getCategories();
      expect(result).toEqual({ ok: true, data: ["Beef"] });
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
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async () =>
        jsonResponse({ body: { meals: [{ strArea: "British" }] } }),
      );

      const service = createMealDbService({
        cache: new ServerCache(),
        fetchFn,
      });

      const result = await service.getAreas();
      expect(result).toEqual({ ok: true, data: ["British"] });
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
      "returns CONFIG_ERROR without calling fetch or falling back for invalid baseUrl %p",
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
      },
    );
  });

  describe("getCategories and getAreas", () => {
    it("deduplicates, trims, sorts deterministically in UK English, and caches for 24 hours", async () => {
      const cache = new ServerCache();
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async (input) => {
        const url = String(input);
        if (url.endsWith("list.php?c=list")) {
          return jsonResponse({
            body: {
              meals: [
                { strCategory: "Seafood" },
                { strCategory: "  Beef  " },
                { strCategory: "beef" },
                { strCategory: "   " },
                { strCategory: "Chicken" },
              ],
            },
          });
        }
        return jsonResponse({
          body: {
            meals: [
              { strArea: "Japanese" },
              { strArea: "British" },
              { strArea: "british" },
              { strArea: "Italian" },
            ],
          },
        });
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

    it("treats null or empty metadata lists as [] without caching them", async () => {
      const cache = new ServerCache();
      const fetchFn = jest
        .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
        .mockResolvedValueOnce(jsonResponse({ body: { meals: null } }))
        .mockResolvedValueOnce(
          jsonResponse({ body: { meals: [{ strCategory: "Vegan" }] } }),
        );

      const service = createMealDbService({ cache, fetchFn });

      expect(await service.getCategories()).toEqual({ ok: true, data: [] });
      expect(cache.getStats().size).toBe(0);
      expect(await service.getCategories()).toEqual({
        ok: true,
        data: ["Vegan"],
      });
      expect(cache.getStats().size).toBe(1);
    });

    it("maps HTTP, network, timeout, malformed JSON, and non-array errors without caching", async () => {
      const cache = new ServerCache();
      const fetchFn = jest
        .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
        .mockResolvedValueOnce(jsonResponse({ status: 503, body: {} }))
        .mockRejectedValueOnce(new TypeError("Socket hang up"))
        .mockRejectedValueOnce(createAbortDomException("TimeoutError"))
        .mockRejectedValueOnce(createAbortDomException("AbortError"))
        .mockResolvedValueOnce(jsonResponse({ rawText: "{not-json" }))
        .mockResolvedValueOnce(jsonResponse({ body: { wrong: [] } }))
        .mockResolvedValueOnce(jsonResponse({ body: { meals: "unexpected" } }))
        .mockResolvedValueOnce(
          jsonResponse({ body: { meals: [{ strCategory: "Pasta" }] } }),
        );

      const service = createMealDbService({ cache, fetchFn });

      const httpError = await service.getCategories();
      expect(httpError).toEqual({
        ok: false,
        error: {
          code: "UPSTREAM_ERROR",
          message: "TheMealDB returned HTTP 503.",
          status: 503,
        },
      });

      const networkError = await service.getCategories();
      expect(networkError.ok).toBe(false);
      if (!networkError.ok) {
        expect(networkError.error.code).toBe("NETWORK_ERROR");
      }

      const timeoutError = await service.getCategories();
      expect(timeoutError.ok).toBe(false);
      if (!timeoutError.ok) {
        expect(timeoutError.error.code).toBe("TIMEOUT");
      }

      const abortError = await service.getCategories();
      expect(abortError.ok).toBe(false);
      if (!abortError.ok) {
        expect(abortError.error.code).toBe("TIMEOUT");
      }

      const invalidJson = await service.getCategories();
      expect(invalidJson.ok).toBe(false);
      if (!invalidJson.ok) {
        expect(invalidJson.error.code).toBe("INVALID_RESPONSE");
      }

      const missingMealsKey = await service.getCategories();
      expect(missingMealsKey.ok).toBe(false);
      if (!missingMealsKey.ok) {
        expect(missingMealsKey.error.code).toBe("INVALID_RESPONSE");
      }

      const nonArrayMeals = await service.getCategories();
      expect(nonArrayMeals.ok).toBe(false);
      if (!nonArrayMeals.ok) {
        expect(nonArrayMeals.error.code).toBe("INVALID_RESPONSE");
      }

      expect(cache.getStats().size).toBe(0);

      expect(await service.getCategories()).toEqual({
        ok: true,
        data: ["Pasta"],
      });
      expect(cache.getStats().size).toBe(1);
    });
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

      const result = await service.searchAndFilterMeals({
        search: "   ",
        categories: ["  "],
        areas: [],
      });

      expect(result).toEqual({
        ok: true,
        data: { meals: [], appliedCategories: [], appliedAreas: [] },
      });
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it("executes search-only queries via search.php, reuses case-insensitive cache keys, and normalises nullable fields", async () => {
      const cache = new ServerCache();
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async () =>
        jsonResponse({
          body: {
            meals: [
              {
                idMeal: "52795",
                strMeal: "Chicken Handi",
                strCategory: null,
                strArea: undefined,
                strInstructions: null,
                strMealThumb: null,
                strTags: null,
                strYoutube: null,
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
      );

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
      expect(fetchFn).toHaveBeenCalledWith(
        `${DEFAULT_MEALDB_API_BASE_URL}/search.php?s=Chicken`,
        expect.anything(),
      );
      expect(cache.get(`${CACHE_KEY_PREFIXES.search}chicken`)).toBeDefined();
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
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async (input) => {
        const url = String(input);
        if (url.endsWith("list.php?c=list")) {
          return jsonResponse({
            body: {
              meals: [
                { strCategory: "Chicken" },
                { strCategory: "Seafood" },
                { strCategory: "Beef" },
              ],
            },
          });
        }
        if (url.endsWith("list.php?a=list")) {
          return jsonResponse({
            body: {
              meals: [{ strArea: "Japanese" }, { strArea: "Italian" }],
            },
          });
        }
        if (url.endsWith("search.php?s=chicken")) {
          return jsonResponse({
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
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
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

      // Reusing cached raw search results for a different filter combination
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

    it("combines filter-only queries in parallel (OR within group, AND across groups), deduplicates, sorts, and reuses filter cache", async () => {
      const cache = new ServerCache();
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async (input) => {
        const url = String(input);
        if (url.endsWith("filter.php?c=Beef")) {
          return jsonResponse({
            body: {
              meals: [
                makeSummary({ idMeal: "10", strMeal: "Beef Wellington" }),
                makeSummary({ idMeal: "20", strMeal: "Cottage Pie" }),
              ],
            },
          });
        }
        if (url.endsWith("filter.php?c=Chicken")) {
          return jsonResponse({
            body: {
              meals: [
                makeSummary({ idMeal: "30", strMeal: "Chicken Pie" }),
                makeSummary({ idMeal: "10", strMeal: "Beef Wellington" }),
              ],
            },
          });
        }
        if (url.endsWith("filter.php?a=British")) {
          return jsonResponse({
            body: {
              meals: [
                makeSummary({ idMeal: "30", strMeal: "Chicken Pie" }),
                makeSummary({ idMeal: "20", strMeal: "Cottage Pie" }),
              ],
            },
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const service = createMealDbService({ cache, fetchFn });

      const result = await service.searchAndFilterMeals({
        categories: ["beef", "chicken"],
        areas: ["british"],
        availableCategories: ["Beef", "Chicken", "Dessert"],
        availableAreas: ["British", "Italian"],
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
      expect(fetchFn).toHaveBeenCalledTimes(3);

      // Reusing cached filter responses without extra HTTP calls
      const second = await service.searchAndFilterMeals({
        categories: ["Chicken"],
        availableCategories: ["Beef", "Chicken", "Dessert"],
      });
      expect(second.ok).toBe(true);
      expect(fetchFn).toHaveBeenCalledTimes(3);

      for (const [url] of fetchFn.mock.calls) {
        expect(String(url)).not.toContain("lookup.php");
        expect(String(url)).not.toContain("list.php");
      }
    });

    it("fails closed when one parallel filter.php request fails while allowing sibling responses to cache", async () => {
      const cache = new ServerCache();
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async (input) => {
        const url = String(input);
        if (url.endsWith("filter.php?c=Beef")) {
          return jsonResponse({
            body: { meals: [makeSummary({ idMeal: "10", strMeal: "Stew" })] },
          });
        }
        if (url.endsWith("filter.php?c=Chicken")) {
          return jsonResponse({ status: 500, body: {} });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const service = createMealDbService({ cache, fetchFn });

      const result = await service.searchAndFilterMeals({
        categories: ["Beef", "Chicken"],
        availableCategories: ["Beef", "Chicken"],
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
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async (input) => {
        const url = String(input);
        if (url.endsWith("list.php?c=list")) {
          return jsonResponse({
            body: { meals: [{ strCategory: "Beef" }, { strCategory: "Chicken" }] },
          });
        }
        if (url.endsWith("list.php?a=list")) {
          return jsonResponse({
            body: { meals: [{ strArea: "Italian" }, { strArea: "British" }] },
          });
        }
        if (url.endsWith("filter.php?c=Beef")) {
          return jsonResponse({
            body: {
              meals: [makeSummary({ idMeal: "1", strMeal: "Beef Stew" })],
            },
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const service = createMealDbService({ cache, fetchFn });

      // Mixed valid + invalid OR group drops "unknown" without fetching filter.php?c=unknown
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

      // Zero-match combinations short-circuit with 0 search/filter calls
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

      // Only list.php?a=list was fetched once during the second short-circuit check
      expect(fetchFn).toHaveBeenCalledTimes(callsBeforeShortCircuit + 1);
      for (const [url] of fetchFn.mock.calls.slice(callsBeforeShortCircuit)) {
        expect(String(url)).toContain("list.php?a=list");
      }
    });

    it("surfaces metadata outages as upstream errors instead of falsely invalidating valid filters", async () => {
      const cache = new ServerCache();
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async () => jsonResponse({ status: 502, body: {} }));

      const service = createMealDbService({ cache, fetchFn });

      const result = await service.searchAndFilterMeals({
        categories: ["Beef"],
      });

      expect(result).toEqual({
        ok: false,
        error: {
          code: "UPSTREAM_ERROR",
          message: "TheMealDB returned HTTP 502.",
          status: 502,
        },
      });
      expect(fetchFn).toHaveBeenCalledTimes(1);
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
        const result = await service.getMealById(invalidId);
        expect(result).toEqual({
          ok: false,
          error: {
            code: "INVALID_ID",
            message: "Invalid meal ID.",
          },
        });
      }

      expect(fetchFn).not.toHaveBeenCalled();
      expect(cache.getStats().misses).toBe(0);
    });

    it("returns parsed MealDetailDto with zero undefined fields and caches for 5 minutes", async () => {
      const cache = new ServerCache();
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async () =>
        jsonResponse({
          body: {
            meals: [
              makeRawMeal({
                idMeal: "52772",
                strTags: null,
                strYoutube: "http://insecure.example/watch?v=1",
              }),
            ],
          },
        }),
      );

      const service = createMealDbService({ cache, fetchFn });

      const first = await service.getMealById("52772");
      const second = await service.getMealById("52772");

      expect(first).toEqual({
        ok: true,
        data: {
          id: "52772",
          name: "Teriyaki Chicken Casserole",
          category: "Chicken",
          area: "Japanese",
          thumbnail:
            "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
          instructions: ["Preheat oven.", "Bake until golden."],
          ingredients: [
            { ingredient: "Chicken", measure: "500g" },
            { ingredient: "Soy Sauce", measure: "3 tbsp" },
          ],
          tags: [],
          youtubeUrl: null,
        },
      });
      if (first.ok) {
        for (const value of Object.values(first.data)) {
          expect(value).not.toBeUndefined();
        }
      }
      expect(second).toEqual(first);
      expect(fetchFn).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(QUERY_TTL_MS + 1);
      await service.getMealById("52772");
      expect(fetchFn).toHaveBeenCalledTimes(2);
    });

    it("maps string meals payload ('Invalid ID'), null, and [] without caching", async () => {
      const cache = new ServerCache();
      const fetchFn = jest
        .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
        .mockResolvedValueOnce(jsonResponse({ body: { meals: "Invalid ID" } }))
        .mockResolvedValueOnce(jsonResponse({ body: { meals: null } }))
        .mockResolvedValueOnce(jsonResponse({ body: { meals: [] } }))
        .mockResolvedValueOnce(jsonResponse({ body: { meals: 42 } }));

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

      const malformed = await service.getMealById("99999999");
      expect(malformed.ok).toBe(false);
      if (!malformed.ok) {
        expect(malformed.error.code).toBe("INVALID_RESPONSE");
      }

      expect(cache.getStats().size).toBe(0);
    });

    it("maps upstream errors on lookup without caching", async () => {
      const cache = new ServerCache();
      const fetchFn = jest
        .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
        .mockRejectedValueOnce(createAbortDomException("TimeoutError"))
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
  });

  describe("cache invalidation and top-level helpers", () => {
    it("invalidates only mealdb keys by default or a narrower prefix and removes single meals", () => {
      const cache = new ServerCache();
      cache.set("other:feature", "keep-me", 60_000);
      cache.set(CACHE_KEY_PREFIXES.categories, ["Beef"], 60_000);
      cache.set(`${CACHE_KEY_PREFIXES.filterCategory}beef`, [], 60_000);
      cache.set(`${CACHE_KEY_PREFIXES.filterCategory}chicken`, [], 60_000);
      cache.set(`${CACHE_KEY_PREFIXES.detail}52772`, { id: "52772" }, 60_000);

      const service = createMealDbService({ cache });

      expect(service.invalidateMeal("bad-id")).toBe(false);
      expect(service.invalidateMeal("52772")).toBe(true);
      expect(service.invalidateMeal("52772")).toBe(false);
      expect(cache.get(`${CACHE_KEY_PREFIXES.detail}52772`)).toBeUndefined();

      expect(service.invalidateCache(CACHE_KEY_PREFIXES.filterCategory)).toBe(
        2,
      );
      expect(cache.get(CACHE_KEY_PREFIXES.categories)).toEqual(["Beef"]);

      expect(service.invalidateCache()).toBe(1);
      expect(cache.get("other:feature")).toBe("keep-me");
    });

    it("delegates top-level convenience exports using provided options", async () => {
      const cache = new ServerCache();
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async (input) => {
        const url = String(input);
        if (url.endsWith("list.php?c=list")) {
          return jsonResponse({ body: { meals: [{ strCategory: "Lamb" }] } });
        }
        if (url.endsWith("list.php?a=list")) {
          return jsonResponse({ body: { meals: [{ strArea: "Greek" }] } });
        }
        if (url.endsWith("search.php?s=lamb")) {
          return jsonResponse({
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
          });
        }
        if (url.endsWith("lookup.php?i=52800")) {
          return jsonResponse({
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
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const options = { cache, fetchFn };

      expect(await getCategories(options)).toEqual({
        ok: true,
        data: ["Lamb"],
      });
      expect(await getAreas(options)).toEqual({
        ok: true,
        data: ["Greek"],
      });
      const searchResult = await searchAndFilterMeals(
        { search: "lamb" },
        options,
      );
      expect(searchResult.ok).toBe(true);

      const detailResult = await getMealById("52800", options);
      expect(detailResult.ok).toBe(true);

      expect(invalidateMealById("52800", options)).toBe(true);
      expect(invalidateMealDbCache(undefined, options)).toBe(3);
    });
  });

  describe("live contract and dynamic ingredient regressions", () => {
    it("strips extra upstream fields from search and lookup payloads and normalises live-like nullable slots", async () => {
      const cache = new ServerCache();
      const waterzooiRaw = {
        idMeal: "53466",
        strMeal: "Belgian Waterzooi Chicken",
        strMealAlternate: null,
        strCategory: "Chicken",
        strArea: null,
        strCountry: "Belgium",
        strInstructions: "Simmer chicken.\r\n\r\nServe hot.",
        strMealThumb:
          "https://www.themealdb.com/images/media/meals/nmxec11782498644.jpg",
        strTags: null,
        strYoutube: "",
        strIngredient1: "Chicken Legs",
        strIngredient7: "Potatoes",
        strIngredient10: "Cream",
        strIngredient16: "",
        strIngredient17: null,
        strMeasure1: "1",
        strMeasure7: "100g ",
        strMeasure10: "1 1/2 cups ",
        strMeasure16: " ",
        strMeasure17: null,
        strSource: "https://junedarville.com/waterzooi.html",
        strImageSource: null,
        strCreativeCommonsConfirmed: null,
        dateModified: "2026-06-26 19:28:54",
      };
      const teriyakiRaw = {
        idMeal: "52772",
        strMeal: "Teriyaki Chicken Casserole",
        strMealAlternate: null,
        strCategory: "Chicken",
        strArea: "Japanese",
        strCountry: "Japan",
        strInstructions: "Preheat oven.",
        strMealThumb:
          "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
        strTags: "Meat,Casserole",
        strYoutube: "https://www.youtube.com/watch?v=4aZr5hZXP_s",
        strIngredient1: "soy sauce",
        strMeasure1: "3/4 cup",
        strSource: null,
        strImageSource: null,
        strCreativeCommonsConfirmed: null,
        dateModified: null,
      };

      const fetchFn = jest
        .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
        .mockResolvedValueOnce(
          jsonResponse({ body: { meals: [waterzooiRaw, teriyakiRaw] } }),
        )
        .mockResolvedValueOnce(jsonResponse({ body: { meals: [waterzooiRaw] } }));

      const service = createMealDbService({ cache, fetchFn });

      const searchResult = await service.searchAndFilterMeals({
        search: "chicken",
      });
      expect(searchResult).toEqual({
        ok: true,
        data: {
          meals: [
            {
              id: "53466",
              name: "Belgian Waterzooi Chicken",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/nmxec11782498644.jpg",
              category: "Chicken",
              area: "Belgium",
            },
            {
              id: "52772",
              name: "Teriyaki Chicken Casserole",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: "Chicken",
              area: "Japanese",
            },
          ],
          appliedCategories: [],
          appliedAreas: [],
        },
      });

      const cachedSearchMeals = cache.get<Record<string, unknown>[]>(
        `${CACHE_KEY_PREFIXES.search}chicken`,
      );
      expect(cachedSearchMeals).toBeDefined();
      expect(cachedSearchMeals?.[0]).toHaveProperty("strCountry", "Belgium");
      for (const extraKey of [
        "strMealAlternate",
        "strSource",
        "strImageSource",
        "strCreativeCommonsConfirmed",
        "dateModified",
      ]) {
        expect(cachedSearchMeals?.[0]).not.toHaveProperty(extraKey);
      }

      const detailResult = await service.getMealById("53466");
      expect(detailResult).toEqual({
        ok: true,
        data: {
          id: "53466",
          name: "Belgian Waterzooi Chicken",
          category: "Chicken",
          area: "Belgium",
          thumbnail:
            "https://www.themealdb.com/images/media/meals/nmxec11782498644.jpg",
          instructions: ["Simmer chicken.", "Serve hot."],
          ingredients: [
            { ingredient: "Chicken Legs", measure: "1" },
            { ingredient: "Potatoes", measure: "100g" },
            { ingredient: "Cream", measure: "1 1/2 cups" },
          ],
          tags: [],
          youtubeUrl: null,
        },
      });
    });

    it("supports dynamic 1..N (>20) ingredient slots and numeric ordering past index 9 in getMealById", async () => {
      const cache = new ServerCache();
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async () =>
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
                strYoutube: "",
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
      );

      const service = createMealDbService({ cache, fetchFn });
      const result = await service.getMealById("52951");

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.ingredients).toEqual([
          { ingredient: "Chicken", measure: "500g" },
          { ingredient: "Soy Sauce", measure: "2 tbsp" },
          { ingredient: "Garlic", measure: "" },
          { ingredient: "Sesame Oil", measure: "1 tsp" },
          { ingredient: "Scallions", measure: "2 sliced" },
        ]);
      }
    });

    it("rejects malformed non-string dynamic ingredient and measure values with INVALID_RESPONSE without caching", async () => {
      const cache = new ServerCache();
      const fetchFn = jest
        .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
        .mockResolvedValueOnce(
          jsonResponse({
            body: {
              meals: [
                {
                  ...makeRawMeal(),
                  strIngredient10: 42,
                },
              ],
            },
          }),
        )
        .mockResolvedValueOnce(
          jsonResponse({
            body: {
              meals: [
                {
                  ...makeRawMeal(),
                  strMeasure21: { amount: 1 },
                },
              ],
            },
          }),
        );

      const service = createMealDbService({ cache, fetchFn });

      const invalidIngredient = await service.getMealById("52772");
      expect(invalidIngredient).toEqual({
        ok: false,
        error: {
          code: "INVALID_RESPONSE",
          message: "TheMealDB lookup response contains an invalid meal record.",
        },
      });

      const invalidMeasure = await service.getMealById("52772");
      expect(invalidMeasure).toEqual({
        ok: false,
        error: {
          code: "INVALID_RESPONSE",
          message: "TheMealDB lookup response contains an invalid meal record.",
        },
      });
      expect(cache.getStats().size).toBe(0);
    });

    it("handles real list.php?a=list and filter.php extra fields while stripping uncached summary metadata", async () => {
      const cache = new ServerCache();
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async (input) => {
        const url = String(input);
        if (url.endsWith("list.php?a=list")) {
          return jsonResponse({
            body: {
              meals: [
                { strArea: "Channel Islander", strCountry: "Guernsey" },
                { strArea: "Channel Islander", strCountry: "Jersey" },
                { strArea: "Dominican", strCountry: "Dominica" },
                { strArea: "Dominican", strCountry: "Dominican Republic" },
                { strArea: "British", strCountry: "United Kingdom" },
              ],
            },
          });
        }
        if (url.endsWith("filter.php?c=Chicken")) {
          return jsonResponse({
            body: {
              meals: [
                {
                  idMeal: "53466",
                  strMeal: "Belgian Waterzooi Chicken",
                  strMealThumb:
                    "https://www.themealdb.com/images/media/meals/nmxec11782498644.jpg",
                  strArea: null,
                  strCountry: "Belgium",
                  dateModified: "2026-06-26 19:28:54",
                },
              ],
            },
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const service = createMealDbService({ cache, fetchFn });

      const areas = await service.getAreas();
      expect(areas).toEqual({
        ok: true,
        data: ["British", "Channel Islander", "Dominican"],
      });

      const filtered = await service.searchAndFilterMeals({
        categories: ["Chicken"],
        availableCategories: ["Chicken"],
      });
      expect(filtered).toEqual({
        ok: true,
        data: {
          meals: [
            {
              id: "53466",
              name: "Belgian Waterzooi Chicken",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/nmxec11782498644.jpg",
              category: null,
              area: "Belgium",
            },
          ],
          appliedCategories: ["Chicken"],
          appliedAreas: [],
        },
      });

      const cachedFilterSummaries = cache.get<Record<string, unknown>[]>(
        `${CACHE_KEY_PREFIXES.filterCategory}chicken`,
      );
      expect(cachedFilterSummaries).toEqual([
        {
          idMeal: "53466",
          strMeal: "Belgian Waterzooi Chicken",
          strMealThumb:
            "https://www.themealdb.com/images/media/meals/nmxec11782498644.jpg",
          strArea: null,
          strCountry: "Belgium",
        },
      ]);
      expect(cachedFilterSummaries?.[0]).not.toHaveProperty("dateModified");
    });

    it("resolves canonical strArea demonyms to strCountry targets on filter-only queries while preserving demonym labels", async () => {
      const cache = new ServerCache();
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async (input) => {
        const url = String(input);
        if (url.endsWith("list.php?a=list")) {
          return jsonResponse({
            body: {
              meals: [
                { strArea: "French", strCountry: "France" },
                { strArea: "American", strCountry: "United States" },
                { strArea: "Channel Islander", strCountry: "Guernsey" },
                { strArea: "Channel Islander", strCountry: "Jersey" },
              ],
            },
          });
        }
        if (url.endsWith("filter.php?a=France")) {
          return jsonResponse({
            body: {
              meals: [
                makeSummary({
                  idMeal: "52904",
                  strMeal: "Beef Bourguignon",
                  strArea: "France",
                  strCountry: "France",
                }),
              ],
            },
          });
        }
        if (url.endsWith("filter.php?a=Guernsey")) {
          return jsonResponse({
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
          });
        }
        if (url.endsWith("filter.php?a=Jersey")) {
          return jsonResponse({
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
          });
        }
        if (url.endsWith("filter.php?a=United%20States")) {
          return jsonResponse({
            body: {
              meals: [
                makeSummary({
                  idMeal: "53085",
                  strMeal: "15-minute chicken & halloumi burgers",
                  strArea: "United States",
                  strCountry: "United States",
                }),
              ],
            },
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const service = createMealDbService({ cache, fetchFn });

      const first = await service.searchAndFilterMeals({
        areas: ["french", "channel islander"],
      });

      expect(first).toEqual({
        ok: true,
        data: {
          meals: [
            {
              id: "52904",
              name: "Beef Bourguignon",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: null,
              area: "France",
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
          appliedAreas: ["French", "Channel Islander"],
        },
      });
      expect(fetchFn).toHaveBeenCalledTimes(4);
      const calledUrls = fetchFn.mock.calls.map(([u]) => String(u));
      expect(calledUrls.some((u) => u.endsWith("filter.php?a=French"))).toBe(
        false,
      );
      expect(
        calledUrls.some((u) => u.includes("filter.php?a=Channel%20Islander")),
      ).toBe(false);

      // Subsequent query passing availableAreas reuses cached country map without extra list.php calls
      const second = await service.searchAndFilterMeals({
        areas: ["American"],
        availableAreas: ["American", "Channel Islander", "French"],
      });
      expect(second.ok).toBe(true);
      if (second.ok) {
        expect(second.data.appliedAreas).toEqual(["American"]);
        expect(second.data.meals.map((m) => m.id)).toEqual(["53085"]);
      }
      expect(fetchFn).toHaveBeenCalledTimes(5);
      expect(fetchFn.mock.calls[4]?.[0]).toBe(
        `${DEFAULT_MEALDB_API_BASE_URL}/filter.php?a=United%20States`,
      );
    });

    it("matches search + area filters via mapped strCountry and trims meal names when sorting", async () => {
      const cache = new ServerCache();
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async (input) => {
        const url = String(input);
        if (url.endsWith("list.php?a=list")) {
          return jsonResponse({
            body: {
              meals: [
                { strArea: "Belgian", strCountry: "Belgium" },
                { strArea: "Indian", strCountry: "India" },
                { strArea: "Japanese", strCountry: "Japan" },
              ],
            },
          });
        }
        if (url.endsWith("search.php?s=chicken")) {
          return jsonResponse({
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
                  idMeal: "52795",
                  strMeal: "Apple & Chicken Handi",
                  strCategory: "Chicken",
                  strArea: "India",
                  strCountry: "India",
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
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const service = createMealDbService({ cache, fetchFn });

      const result = await service.searchAndFilterMeals({
        search: "chicken",
        areas: ["belgian", "indian"],
      });

      expect(result).toEqual({
        ok: true,
        data: {
          meals: [
            {
              id: "52795",
              name: "Apple & Chicken Handi",
              thumbnail:
                "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
              category: "Chicken",
              area: "India",
            },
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
          appliedAreas: ["Belgian", "Indian"],
        },
      });
    });
  });

  describe("edge-case payload validation, default options, and error propagation", () => {
    it("uses default options (DEFAULT_FETCH_TIMEOUT_MS and singleton ServerCache) when omitted", async () => {
      expect(DEFAULT_FETCH_TIMEOUT_MS).toBe(8_000);

      const originalFetch = globalThis.fetch;
      const fetchMock = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async () =>
        jsonResponse({ body: { meals: [{ strCategory: "Seafood" }] } }),
      );
      globalThis.fetch = fetchMock;

      try {
        const service = createMealDbService();
        const first = await service.getCategories();
        const second = await service.getCategories();

        expect(first).toEqual({ ok: true, data: ["Seafood"] });
        expect(second).toEqual({ ok: true, data: ["Seafood"] });
        expect(fetchMock).toHaveBeenCalledTimes(1);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it("ignores null or missing strCategory entries and rejects invalid category list payloads", async () => {
      const fetchWithNulls = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async () =>
        jsonResponse({
          body: {
            meals: [{ strCategory: null }, {}, { strCategory: "Beef" }],
          },
        }),
      );

      const serviceWithNulls = createMealDbService({
        cache: new ServerCache(),
        fetchFn: fetchWithNulls,
      });
      expect(await serviceWithNulls.getCategories()).toEqual({
        ok: true,
        data: ["Beef"],
      });

      const fetchInvalidItem = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async () =>
        jsonResponse({ body: { meals: [{ strCategory: 123 }] } }),
      );
      const serviceInvalidItem = createMealDbService({
        cache: new ServerCache(),
        fetchFn: fetchInvalidItem,
      });
      expect(await serviceInvalidItem.getCategories()).toEqual({
        ok: false,
        error: {
          code: "INVALID_RESPONSE",
          message: "TheMealDB strCategory list contains invalid items.",
        },
      });
    });

    it("handles null, malformed, blank, and duplicate area metadata payloads and propagates getAreas errors", async () => {
      const nullCache = new ServerCache();
      const nullAreasFetch = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async () => jsonResponse({ body: { meals: null } }));
      const nullService = createMealDbService({
        cache: nullCache,
        fetchFn: nullAreasFetch,
      });

      expect(await nullService.getAreas()).toEqual({ ok: true, data: [] });
      expect(nullCache.getStats().size).toBe(0);

      for (const badBody of [
        { meals: "not-an-array" },
        { meals: [{ strArea: 123 }] },
      ]) {
        const badService = createMealDbService({
          cache: new ServerCache(),
          fetchFn: jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(
            async () => jsonResponse({ body: badBody }),
          ),
        });
        const badResult = await badService.getAreas();
        expect(badResult.ok).toBe(false);
        if (!badResult.ok) {
          expect(badResult.error.code).toBe("INVALID_RESPONSE");
        }
      }

      const mixedAreasService = createMealDbService({
        cache: new ServerCache(),
        fetchFn: jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(
          async (input) => {
            const url = String(input);
            if (url.endsWith("list.php?a=list")) {
              return jsonResponse({
                body: {
                  meals: [
                    { strArea: null, strCountry: "Ignored" },
                    { strArea: "   ", strCountry: "Ignored" },
                    { strArea: "Belgian", strCountry: "  " },
                    { strArea: "Belgian", strCountry: "Belgium" },
                    { strArea: "Belgian", strCountry: "belgium" },
                  ],
                },
              });
            }
            if (url.endsWith("filter.php?a=Belgium")) {
              return jsonResponse({
                body: {
                  meals: [
                    makeSummary({
                      idMeal: "53466",
                      strMeal: "Belgian Waterzooi",
                    }),
                  ],
                },
              });
            }
            throw new Error(`Unexpected URL: ${url}`);
          },
        ),
      });

      const areaResult = await mixedAreasService.searchAndFilterMeals({
        areas: ["Belgian"],
      });
      expect(areaResult.ok).toBe(true);
      if (areaResult.ok) {
        expect(areaResult.data.meals.map((meal) => meal.id)).toEqual(["53466"]);
      }

      const failingAreasService = createMealDbService({
        cache: new ServerCache(),
        fetchFn: jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(
          async () => jsonResponse({ status: 503, body: { error: "down" } }),
        ),
      });
      expect(await failingAreasService.getAreas()).toEqual({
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
        fetchFn: jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(
          async () => jsonResponse({ body: { meals: null } }),
        ),
      });

      expect(
        await emptyFilterService.searchAndFilterMeals({
          categories: ["Beef"],
          availableCategories: ["Beef"],
        }),
      ).toEqual({
        ok: true,
        data: {
          meals: [],
          appliedCategories: ["Beef"],
          appliedAreas: [],
        },
      });
      expect(cache.getStats().size).toBe(0);

      for (const badBody of [
        { meals: "not-an-array" },
        { meals: [{ idMeal: "", strMeal: "Broken" }] },
      ]) {
        const badFilterService = createMealDbService({
          cache: new ServerCache(),
          fetchFn: jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(
            async () => jsonResponse({ body: badBody }),
          ),
        });
        const res = await badFilterService.searchAndFilterMeals({
          categories: ["Beef"],
          availableCategories: ["Beef"],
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
          fetchFn: jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(
            async () => jsonResponse({ body: badSearchBody }),
          ),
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

    it("maps response.json() timeouts and upstream search/area/lookup failures cleanly", async () => {
      const bodyTimeoutService = createMealDbService({
        cache: new ServerCache(),
        fetchFn: jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(
          async () =>
            ({
              ok: true,
              status: 200,
              json: async () => {
                throw createAbortDomException("TimeoutError");
              },
            }) as unknown as Response,
        ),
      });
      expect(await bodyTimeoutService.getCategories()).toEqual({
        ok: false,
        error: {
          code: "TIMEOUT",
          message: "TheMealDB response body timed out.",
        },
      });

      const failingAreaMetaService = createMealDbService({
        cache: new ServerCache(),
        fetchFn: jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(
          async () => jsonResponse({ status: 502, body: {} }),
        ),
      });
      expect(
        await failingAreaMetaService.searchAndFilterMeals({
          areas: ["Italian"],
        }),
      ).toEqual({
        ok: false,
        error: {
          code: "UPSTREAM_ERROR",
          message: "TheMealDB returned HTTP 502.",
          status: 502,
        },
      });

      const failingSearchService = createMealDbService({
        cache: new ServerCache(),
        fetchFn: jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(
          async () => jsonResponse({ status: 500, body: {} }),
        ),
      });
      expect(
        await failingSearchService.searchAndFilterMeals({ search: "curry" }),
      ).toEqual({
        ok: false,
        error: {
          code: "UPSTREAM_ERROR",
          message: "TheMealDB returned HTTP 500.",
          status: 500,
        },
      });

      const failingAreaFilterService = createMealDbService({
        cache: new ServerCache(),
        fetchFn: jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(
          async () => jsonResponse({ status: 503, body: {} }),
        ),
      });
      expect(
        await failingAreaFilterService.searchAndFilterMeals({
          areas: ["Italian"],
          availableAreas: ["Italian"],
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

    it("short-circuits empty allowlists and ignores blank or duplicate allowlist entries", async () => {
      const fetchFn = jest.fn<
        ReturnType<typeof fetch>,
        Parameters<typeof fetch>
      >(async () =>
        jsonResponse({
          body: {
            meals: [makeSummary({ idMeal: "52772", strMeal: "Chicken" })],
          },
        }),
      );
      const service = createMealDbService({
        cache: new ServerCache(),
        fetchFn,
      });

      expect(
        await service.searchAndFilterMeals({
          categories: ["Chicken"],
          availableCategories: [],
        }),
      ).toEqual({
        ok: true,
        data: {
          meals: [],
          appliedCategories: [],
          appliedAreas: [],
        },
      });
      expect(fetchFn).not.toHaveBeenCalled();

      const dedupedResult = await service.searchAndFilterMeals({
        categories: ["chicken"],
        availableCategories: ["   ", "Chicken", "chicken"],
      });
      expect(dedupedResult.ok).toBe(true);
      if (dedupedResult.ok) {
        expect(dedupedResult.data.appliedCategories).toEqual(["Chicken"]);
      }
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });
  });
});
