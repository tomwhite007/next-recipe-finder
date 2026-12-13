/** @jest-environment node */

import type { IncomingMessage, ServerResponse } from "node:http";
import type { GetServerSidePropsContext, GetServerSidePropsResult } from "next";
import { getServerSideProps, type HomeProps } from "@/pages/index";
import type { MealCardDto } from "@/lib/domain/meal";
import {
  getAreas,
  getCategories,
  searchAndFilterMeals,
} from "@/lib/services/mealdb";

jest.mock("@/lib/services/mealdb", () => ({
  getCategories: jest.fn(),
  getAreas: jest.fn(),
  searchAndFilterMeals: jest.fn(),
}));

const mockedGetCategories = getCategories as jest.MockedFunction<
  typeof getCategories
>;
const mockedGetAreas = getAreas as jest.MockedFunction<typeof getAreas>;
const mockedSearchAndFilterMeals =
  searchAndFilterMeals as jest.MockedFunction<typeof searchAndFilterMeals>;

function makeMeals(count: number): MealCardDto[] {
  return Array.from({ length: count }, (_, index) => ({
    id: String(52000 + index),
    name: `Meal ${index + 1}`,
    thumbnail: `https://www.themealdb.com/images/media/meals/meal-${index + 1}.jpg`,
    category: "Chicken",
    area: "British",
  }));
}

function createSsrContext(
  query: Record<string, string | string[] | undefined> = {},
): {
  context: GetServerSidePropsContext;
  res: ServerResponse;
  headers: Record<string, string>;
} {
  const headers: Record<string, string> = {};
  const req = { headers: {} } as IncomingMessage;
  const res = {
    statusCode: 200,
    setHeader: jest.fn(
      (name: string, value: string | number | readonly string[]) => {
        headers[name] = Array.isArray(value) ? value.join(", ") : String(value);
        return res;
      },
    ),
  } as unknown as ServerResponse;

  return {
    context: {
      req,
      res,
      query,
      resolvedUrl: "/",
    } as GetServerSidePropsContext,
    res,
    headers,
  };
}

async function extractProps(
  result: GetServerSidePropsResult<HomeProps>,
): Promise<HomeProps> {
  if (!("props" in result)) {
    throw new Error("Expected SSR props");
  }
  return result.props;
}

describe("pages/index getServerSideProps", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetCategories.mockResolvedValue({
      ok: true,
      data: ["Beef", "Chicken", "Vegetarian"],
    });
    mockedGetAreas.mockResolvedValue({
      ok: true,
      data: ["British", "Italian", "Japanese"],
    });
    mockedSearchAndFilterMeals.mockResolvedValue({
      ok: true,
      data: {
        meals: [],
        appliedCategories: [],
        appliedAreas: [],
      },
    });
  });

  it("loads metadata without searching on unfiltered / and sets 1h cache headers", async () => {
    const { context, headers } = createSsrContext({});
    const props = await extractProps(await getServerSideProps(context));

    expect(mockedGetCategories).toHaveBeenCalledTimes(1);
    expect(mockedGetAreas).toHaveBeenCalledTimes(1);
    expect(mockedSearchAndFilterMeals).not.toHaveBeenCalled();

    expect(props).toEqual({
      meals: [],
      totalMeals: 0,
      currentPage: 1,
      totalPages: 0,
      categories: ["Beef", "Chicken", "Vegetarian"],
      areas: ["British", "Italian", "Japanese"],
      searchQuery: "",
      selectedCategories: [],
      selectedAreas: [],
      hasActiveQuery: false,
      hasRawFilterParams: false,
      currentUrl: "/",
      errorMessage: null,
      metadataErrorMessage: null,
    });

    expect(headers["Cache-Control"]).toBe(
      "public, s-maxage=3600, stale-while-revalidate=86400",
    );
    expect(headers["Netlify-CDN-Cache-Control"]).toBe(
      "public, durable, s-maxage=3600, stale-while-revalidate=86400",
    );
  });

  it("runs search-only queries concurrently with metadata, paginates to 12 items, and sets 60s cache headers", async () => {
    const allMeals = makeMeals(25);
    mockedSearchAndFilterMeals.mockResolvedValue({
      ok: true,
      data: {
        meals: allMeals,
        appliedCategories: [],
        appliedAreas: [],
      },
    });

    const { context, headers } = createSsrContext({ search: "chicken" });
    const props = await extractProps(await getServerSideProps(context));

    expect(mockedSearchAndFilterMeals).toHaveBeenCalledWith({
      search: "chicken",
      categories: [],
      areas: [],
    });

    expect(props.meals).toHaveLength(12);
    expect(props.totalMeals).toBe(25);
    expect(props.currentPage).toBe(1);
    expect(props.totalPages).toBe(3);
    expect(props.currentUrl).toBe("/?search=chicken");
    expect(headers["Cache-Control"]).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    expect(headers["Netlify-CDN-Cache-Control"]).toBe(
      "public, durable, s-maxage=60, stale-while-revalidate=300",
    );
  });

  it("passes metadata allowlists for combined search and filters and clamps out-of-range pages", async () => {
    const allMeals = makeMeals(15);
    mockedSearchAndFilterMeals.mockResolvedValue({
      ok: true,
      data: {
        meals: allMeals,
        appliedCategories: ["Chicken"],
        appliedAreas: ["Italian"],
      },
    });

    const { context } = createSsrContext({
      search: "pasta",
      category: "chicken",
      area: "italian",
      page: "99",
    });
    const props = await extractProps(await getServerSideProps(context));

    expect(mockedSearchAndFilterMeals).toHaveBeenCalledWith({
      search: "pasta",
      categories: ["chicken"],
      areas: ["italian"],
    });

    expect(props.meals).toHaveLength(3);
    expect(props.currentPage).toBe(2);
    expect(props.totalPages).toBe(2);
    expect(props.selectedCategories).toEqual(["Chicken"]);
    expect(props.selectedAreas).toEqual(["Italian"]);
    expect(props.currentUrl).toBe(
      "/?search=pasta&category=Chicken&area=Italian&page=2",
    );
  });

  it("falls back to page 1 for invalid page parameters and handles unmatched filter parameters cleanly", async () => {
    mockedSearchAndFilterMeals.mockResolvedValue({
      ok: true,
      data: {
        meals: [],
        appliedCategories: [],
        appliedAreas: [],
      },
    });

    const { context } = createSsrContext({
      category: "NonExistent",
      page: "abc",
    });
    const props = await extractProps(await getServerSideProps(context));

    expect(props.hasActiveQuery).toBe(true);
    expect(props.hasRawFilterParams).toBe(true);
    expect(props.selectedCategories).toEqual([]);
    expect(props.meals).toEqual([]);
    expect(props.currentPage).toBe(1);
    expect(props.errorMessage).toBeNull();
    expect(props.currentUrl).toBe("/");
  });

  it("returns HTTP 503 and no-store when filter metadata and searchAndFilterMeals fail", async () => {
    mockedGetCategories.mockResolvedValue({
      ok: false,
      error: {
        code: "UPSTREAM_ERROR",
        message: "TheMealDB returned HTTP 503.",
        status: 503,
      },
    });
    mockedSearchAndFilterMeals.mockResolvedValue({
      ok: false,
      error: {
        code: "UPSTREAM_ERROR",
        message: "TheMealDB returned HTTP 503.",
        status: 503,
      },
    });

    const { context, res, headers } = createSsrContext({
      category: "Beef",
      page: "2",
    });
    const props = await extractProps(await getServerSideProps(context));

    expect(res.statusCode).toBe(503);
    expect(props.errorMessage).toBe(
      "We could not load recipes right now. Please try again shortly.",
    );
    expect(props.currentUrl).toBe("/?category=Beef&page=2");
    expect(headers["Cache-Control"]).toBe("no-store");
    expect(headers["Netlify-CDN-Cache-Control"]).toBeUndefined();
  });

  it("returns HTTP 503, a friendly error message, and no-store when searchAndFilterMeals fails", async () => {
    mockedSearchAndFilterMeals.mockResolvedValue({
      ok: false,
      error: {
        code: "TIMEOUT",
        message: "Upstream timeout at internal endpoint",
      },
    });

    const { context, res, headers } = createSsrContext({ search: "curry" });
    const props = await extractProps(await getServerSideProps(context));

    expect(res.statusCode).toBe(503);
    expect(props.errorMessage).toBe(
      "We could not load recipes right now. Please try again shortly.",
    );
    expect(props.errorMessage).not.toContain("Upstream timeout");
    expect(props.currentUrl).toBe("/?search=curry");
    expect(headers["Cache-Control"]).toBe("no-store");
  });

  it("supports partial metadata degradation on search-only requests whilst keeping HTTP 200 and setting no-store", async () => {
    mockedGetAreas.mockResolvedValue({
      ok: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Connection reset",
      },
    });
    mockedSearchAndFilterMeals.mockResolvedValue({
      ok: true,
      data: {
        meals: makeMeals(2),
        appliedCategories: [],
        appliedAreas: [],
      },
    });

    const { context, res, headers } = createSsrContext({ search: "chicken" });
    const props = await extractProps(await getServerSideProps(context));

    expect(res.statusCode).toBe(200);
    expect(props.errorMessage).toBeNull();
    expect(props.metadataErrorMessage).toBe(
      "Cuisine filters are temporarily unavailable. You can still search or filter by category.",
    );
    expect(props.meals).toHaveLength(2);
    expect(headers["Cache-Control"]).toBe("no-store");
  });

  it("emits strictly JSON-serialisable props with zero undefined values", async () => {
    const { context } = createSsrContext({});
    const props = await extractProps(await getServerSideProps(context));

    expect(JSON.parse(JSON.stringify(props))).toEqual(props);
  });

  it("reports combined metadata failure message when both categories and areas fail", async () => {
    mockedGetCategories.mockResolvedValue({
      ok: false,
      error: { code: "UPSTREAM_ERROR", message: "Categories down", status: 503 },
    });
    mockedGetAreas.mockResolvedValue({
      ok: false,
      error: { code: "UPSTREAM_ERROR", message: "Areas down", status: 503 },
    });

    const { context, headers } = createSsrContext({});
    const props = await extractProps(await getServerSideProps(context));

    expect(props.categories).toEqual([]);
    expect(props.areas).toEqual([]);
    expect(props.errorMessage).toBeNull();
    expect(props.metadataErrorMessage).toBe(
      "Filter options are temporarily unavailable. You can still search by meal name or try again.",
    );
    expect(headers["Cache-Control"]).toBe("no-store");
  });

  it("allows filter queries to proceed when only the unrequested metadata group fails", async () => {
    mockedGetAreas.mockResolvedValue({
      ok: false,
      error: { code: "TIMEOUT", message: "Areas timed out" },
    });
    mockedSearchAndFilterMeals.mockResolvedValue({
      ok: true,
      data: {
        meals: makeMeals(1),
        appliedCategories: ["Chicken"],
        appliedAreas: [],
      },
    });

    const { context: catCtx, headers: catHeaders } = createSsrContext({
      category: "Chicken",
    });
    const catProps = await extractProps(await getServerSideProps(catCtx));

    expect(mockedSearchAndFilterMeals).toHaveBeenCalledWith({
      search: "",
      categories: ["Chicken"],
      areas: [],
    });
    expect(catProps.errorMessage).toBeNull();
    expect(catProps.metadataErrorMessage).toBe(
      "Cuisine filters are temporarily unavailable. You can still search or filter by category.",
    );
    expect(catHeaders["Cache-Control"]).toBe("no-store");

    jest.clearAllMocks();
    mockedGetCategories.mockResolvedValue({
      ok: false,
      error: { code: "TIMEOUT", message: "Categories timed out" },
    });
    mockedGetAreas.mockResolvedValue({
      ok: true,
      data: ["British", "Italian", "Japanese"],
    });
    mockedSearchAndFilterMeals.mockResolvedValue({
      ok: true,
      data: {
        meals: makeMeals(1),
        appliedCategories: [],
        appliedAreas: ["Italian"],
      },
    });

    const { context: areaCtx, headers: areaHeaders } = createSsrContext({
      area: "Italian",
    });
    const areaProps = await extractProps(await getServerSideProps(areaCtx));

    expect(mockedSearchAndFilterMeals).toHaveBeenCalledWith({
      search: "",
      categories: [],
      areas: ["Italian"],
    });
    expect(areaProps.errorMessage).toBeNull();
    expect(areaProps.metadataErrorMessage).toBe(
      "Category filters are temporarily unavailable. You can still search or filter by cuisine.",
    );
    expect(areaHeaders["Cache-Control"]).toBe("no-store");
  });
});
