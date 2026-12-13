/** @jest-environment node */

import type { IncomingMessage, ServerResponse } from "node:http";
import type { GetServerSidePropsContext, GetServerSidePropsResult } from "next";
import { getServerSideProps, type MealDetailPageProps } from "@/pages/meals/[id]";
import type { MealDetailDto } from "@/lib/domain/meal";
import { getMealById } from "@/lib/services/mealdb";

jest.mock("@/lib/services/mealdb", () => ({
  getMealById: jest.fn(),
}));

const mockedGetMealById = getMealById as jest.MockedFunction<typeof getMealById>;

function makeMealDetail(overrides: Partial<MealDetailDto> = {}): MealDetailDto {
  return {
    id: "52772",
    name: "Teriyaki Chicken Casserole",
    category: "Chicken",
    area: "Japanese",
    thumbnail:
      "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
    instructions: [
      "Preheat oven to 350°F.",
      "Bake the chicken in teriyaki sauce until tender.",
    ],
    ingredients: [
      { ingredient: "Soy Sauce", measure: "3/4 cup" },
      { ingredient: "Chicken Breasts", measure: "2" },
    ],
    tags: ["Meat", "Casserole"],
    youtubeUrl: "https://www.youtube.com/watch?v=4aZr5hZXP_s",
    ...overrides,
  };
}

function createSsrContext(options: {
  params?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
} = {}): {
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
      params: options.params,
      query: options.query ?? {},
      resolvedUrl: "/meals/52772",
    } as GetServerSidePropsContext,
    res,
    headers,
  };
}

async function extractProps(
  result: GetServerSidePropsResult<MealDetailPageProps>,
): Promise<MealDetailPageProps> {
  if (!("props" in result)) {
    throw new Error("Expected SSR props");
  }
  return result.props;
}

describe("pages/meals/[id] getServerSideProps", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns found props, HTTP 200, and 60s HTTP/CDN cache headers for a valid meal", async () => {
    const meal = makeMealDetail();
    mockedGetMealById.mockResolvedValue({ ok: true, data: meal });

    const { context, res, headers } = createSsrContext({
      params: { id: "52772" },
    });
    const props = await extractProps(await getServerSideProps(context));

    expect(mockedGetMealById).toHaveBeenCalledTimes(1);
    expect(mockedGetMealById).toHaveBeenCalledWith("52772");
    expect(res.statusCode).toBe(200);
    expect(props).toEqual({
      status: "found",
      meal,
      returnPath: "/",
    });
    expect(headers["Cache-Control"]).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    expect(headers["Netlify-CDN-Cache-Control"]).toBe(
      "public, durable, s-maxage=60, stale-while-revalidate=300",
    );
  });

  it("preserves safe from query params and rejects unsafe open-redirect values", async () => {
    const meal = makeMealDetail();
    mockedGetMealById.mockResolvedValue({ ok: true, data: meal });

    const safeReturn = "/?search=chicken&category=Chicken&page=2";
    const { context: safeCtx } = createSsrContext({
      params: { id: "52772" },
      query: { from: safeReturn },
    });
    const safeProps = await extractProps(await getServerSideProps(safeCtx));
    expect(safeProps.returnPath).toBe(safeReturn);

    for (const unsafeFrom of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/meals/123",
    ]) {
      const { context: unsafeCtx } = createSsrContext({
        params: { id: "52772" },
        query: { from: unsafeFrom },
      });
      const unsafeProps = await extractProps(
        await getServerSideProps(unsafeCtx),
      );
      expect(unsafeProps.returnPath).toBe("/");
    }
  });

  it("short-circuits malformed, empty, missing, and array IDs with HTTP 404 and no-store", async () => {
    const invalidParams: Array<
      Record<string, string | string[] | undefined> | undefined
    > = [
      { id: "5309988xxx" },
      { id: "" },
      {},
      undefined,
      { id: ["52772"] },
    ];

    for (const params of invalidParams) {
      const { context, res, headers } = createSsrContext({
        params,
        query: { from: "/?search=pasta" },
      });
      const props = await extractProps(await getServerSideProps(context));

      expect(mockedGetMealById).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(404);
      expect(headers["Cache-Control"]).toBe("no-store");
      expect(headers["Netlify-CDN-Cache-Control"]).toBeUndefined();
      expect(props).toEqual({
        status: "not_found",
        reason: "invalid_id",
        returnPath: "/?search=pasta",
      });
    }
  });

  it("maps NOT_FOUND from getMealById to HTTP 404, no-store, and not_found props", async () => {
    mockedGetMealById.mockResolvedValue({
      ok: false,
      error: { code: "NOT_FOUND", message: "Meal not found." },
    });

    const { context, res, headers } = createSsrContext({
      params: { id: "5309988" },
      query: { from: "/?category=Beef" },
    });
    const props = await extractProps(await getServerSideProps(context));

    expect(res.statusCode).toBe(404);
    expect(headers["Cache-Control"]).toBe("no-store");
    expect(headers["Netlify-CDN-Cache-Control"]).toBeUndefined();
    expect(props).toEqual({
      status: "not_found",
      reason: "not_found",
      returnPath: "/?category=Beef",
    });
  });

  it("maps upstream INVALID_ID (e.g. { meals: 'Invalid ID' }) to HTTP 404 and no-store", async () => {
    mockedGetMealById.mockResolvedValue({
      ok: false,
      error: { code: "INVALID_ID", message: "Invalid meal ID." },
    });

    const { context, res, headers } = createSsrContext({
      params: { id: "999999999999999" },
    });
    const props = await extractProps(await getServerSideProps(context));

    expect(res.statusCode).toBe(404);
    expect(headers["Cache-Control"]).toBe("no-store");
    expect(props).toEqual({
      status: "not_found",
      reason: "invalid_id",
      returnPath: "/",
    });
  });

  it("maps upstream, timeout, network, and invalid-response errors to HTTP 503, no-store, and canonical retryHref", async () => {
    const errorCodes = [
      "TIMEOUT",
      "NETWORK_ERROR",
      "UPSTREAM_ERROR",
      "INVALID_RESPONSE",
    ] as const;

    for (const code of errorCodes) {
      mockedGetMealById.mockResolvedValue({
        ok: false,
        error: {
          code,
          message: `Internal upstream failure (${code})`,
          status: code === "UPSTREAM_ERROR" ? 503 : undefined,
        },
      });

      const { context: withFromCtx, res, headers } = createSsrContext({
        params: { id: "52772" },
        query: { from: "/?search=chicken&page=2" },
      });
      const propsWithFrom = await extractProps(
        await getServerSideProps(withFromCtx),
      );

      expect(res.statusCode).toBe(503);
      expect(headers["Cache-Control"]).toBe("no-store");
      expect(headers["Netlify-CDN-Cache-Control"]).toBeUndefined();
      expect(propsWithFrom).toEqual({
        status: "error",
        errorMessage:
          "We could not load this recipe right now. Please try again shortly.",
        retryHref:
          "/meals/52772?from=%2F%3Fsearch%3Dchicken%26page%3D2",
        returnPath: "/?search=chicken&page=2",
      });
      if (propsWithFrom.status === "error") {
        expect(propsWithFrom.errorMessage).not.toContain("Internal upstream");
      }

      const { context: rootCtx } = createSsrContext({
        params: { id: "52772" },
      });
      const rootProps = await extractProps(await getServerSideProps(rootCtx));
      expect(rootProps).toEqual({
        status: "error",
        errorMessage:
          "We could not load this recipe right now. Please try again shortly.",
        retryHref: "/meals/52772",
        returnPath: "/",
      });
    }
  });

  it("emits strictly JSON-serialisable props with zero undefined values across all states", async () => {
    mockedGetMealById.mockResolvedValueOnce({
      ok: true,
      data: makeMealDetail({
        category: null,
        area: null,
        thumbnail: null,
        youtubeUrl: null,
      }),
    });
    const { context: foundCtx } = createSsrContext({ params: { id: "52772" } });
    const foundProps = await extractProps(await getServerSideProps(foundCtx));
    expect(JSON.parse(JSON.stringify(foundProps))).toEqual(foundProps);

    const { context: invalidCtx } = createSsrContext({
      params: { id: "bad-id" },
    });
    const notFoundProps = await extractProps(
      await getServerSideProps(invalidCtx),
    );
    expect(JSON.parse(JSON.stringify(notFoundProps))).toEqual(notFoundProps);

    mockedGetMealById.mockResolvedValueOnce({
      ok: false,
      error: { code: "TIMEOUT", message: "Timed out" },
    });
    const { context: errorCtx } = createSsrContext({ params: { id: "52772" } });
    const errorProps = await extractProps(await getServerSideProps(errorCtx));
    expect(JSON.parse(JSON.stringify(errorProps))).toEqual(errorProps);
  });
});
