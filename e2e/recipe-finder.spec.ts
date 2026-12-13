import { expect, test } from "@playwright/test";
import {
  AXE_AUDIT_ROUTES,
  createSlowSearchQuery,
  createTransientMealId,
  createTransientSearchQuery,
  expectAccessiblePage,
  expectNoHorizontalOverflow,
  getActiveFilters,
  getAreaGroup,
  getCategoryGroup,
  getFilterAside,
  getMealCardsList,
  getPagination,
  getResultsRegion,
  getSearchbox,
  stubNextImages,
  stubYoutubeEmbeds,
} from "./helpers";

test.describe("Core user journeys (JavaScript enabled)", () => {
  test.beforeEach(async ({ page }) => {
    await stubNextImages(page);
    await stubYoutubeEmbeds(page);
  });

  test("renders default landing state with open desktop filters and hidden noscript submit", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { level: 1, name: "Recipe Finder" }),
    ).toBeVisible();
    await expect(
      page.getByText("Search for a meal or use filters to discover recipes!"),
    ).toBeVisible();

    const filterDetails = getFilterAside(page).locator("details");
    await expect(filterDetails).toHaveAttribute("open", "");
    await expect(
      page.getByRole("button", { name: "Apply Filters" }),
    ).toHaveCount(0);
  });

  test("supports search, multi-select OR/AND filtering, live status updates, badge removal, and Clear all", async ({
    page,
  }) => {
    await page.goto("/");

    await getSearchbox(page).fill("Chicken");
    await page.getByRole("button", { name: "Search" }).click();

    await expect(page).toHaveURL("/?search=Chicken");
    const resultsRegion = getResultsRegion(page);
    await expect(
      resultsRegion.getByRole("heading", {
        level: 2,
        name: "Found 15 meals (Page 1 of 2)",
      }),
    ).toBeVisible();

    const categoryGroup = getCategoryGroup(page);
    const areaGroup = getAreaGroup(page);

    await categoryGroup.getByRole("checkbox", { name: "Chicken" }).check();
    await expect(page).toHaveURL(/category=Chicken/);

    await categoryGroup.getByRole("checkbox", { name: "Beef" }).check();
    await expect(page).toHaveURL(/category=Beef/);

    // Exercises migrated demonym resolution (Belgian -> Belgium) and comma-containing area.
    await areaGroup.getByRole("checkbox", { name: "Belgian" }).check();
    await expect(page).toHaveURL(/area=Belgian/);
    await expect(
      resultsRegion.getByRole("heading", { level: 2, name: "Found 1 meal" }),
    ).toBeVisible();

    await areaGroup
      .getByRole("checkbox", { name: "Antiguan, Barbudan" })
      .check();
    await expect(page).toHaveURL(/Antiguan/);

    await expect(
      resultsRegion.getByRole("heading", { level: 2, name: "Found 2 meals" }),
    ).toBeVisible();
    await expect(resultsRegion.getByRole("status")).toHaveText("Found 2 meals");

    const mealCards = getMealCardsList(page).getByRole("listitem");
    await expect(mealCards).toHaveCount(2);
    await expect(
      resultsRegion.getByRole("link", { name: /Antiguan Pepperpot Chicken/ }),
    ).toBeVisible();
    await expect(
      resultsRegion.getByRole("link", { name: /Belgian Waterzooi Chicken/ }),
    ).toBeVisible();

    const activeFilters = getActiveFilters(page);
    await expect(
      activeFilters.getByRole("link", { name: "Remove Category: Chicken" }),
    ).toBeVisible();
    await expect(
      activeFilters.getByRole("link", { name: "Remove Category: Beef" }),
    ).toBeVisible();
    await expect(
      activeFilters.getByRole("link", { name: "Remove Area: Belgian" }),
    ).toBeVisible();
    await expect(
      activeFilters.getByRole("link", {
        name: "Remove Area: Antiguan, Barbudan",
      }),
    ).toBeVisible();

    await activeFilters
      .getByRole("link", { name: "Remove Area: Antiguan, Barbudan" })
      .click();
    await expect(page).toHaveURL(/search=Chicken/);
    await expect(page).not.toHaveURL(/Antiguan/);
    await expect(
      resultsRegion.getByRole("heading", { level: 2, name: "Found 1 meal" }),
    ).toBeVisible();
    await expect(
      resultsRegion.getByRole("link", { name: /Belgian Waterzooi Chicken/ }),
    ).toBeVisible();

    await activeFilters.getByRole("link", { name: "Clear all" }).click();
    await expect(page).toHaveURL("/?search=Chicken");
    await expect(
      resultsRegion.getByRole("heading", {
        level: 2,
        name: "Found 15 meals (Page 1 of 2)",
      }),
    ).toBeVisible();
  });

  test("trims leading whitespace before sorting and resolves multi-country demonyms", async ({
    page,
  }) => {
    await page.goto("/?category=Vegetarian");

    const resultsRegion = getResultsRegion(page);
    const headings = getMealCardsList(page).getByRole("heading", {
      level: 3,
    });
    await expect(headings).toHaveText([
      "Aubergine Bake",
      "Bubble & Squeak",
      "Spicy Arrabiata Penne",
    ]);

    await page.goto("/?area=Channel+Islander");
    await expect(
      resultsRegion.getByRole("heading", { level: 2, name: "Found 2 meals" }),
    ).toBeVisible();
    await expect(
      resultsRegion.getByRole("link", { name: /Guernsey Chicken Stew/ }),
    ).toBeVisible();
    await expect(
      resultsRegion.getByRole("link", { name: /Jersey Chicken Pie/ }),
    ).toBeVisible();
  });

  test("paginates filter-only results and clamps out-of-range pages", async ({
    page,
  }) => {
    await page.goto("/?category=Chicken");

    const resultsRegion = getResultsRegion(page);
    await expect(
      resultsRegion.getByRole("heading", {
        level: 2,
        name: "Found 15 meals (Page 1 of 2)",
      }),
    ).toBeVisible();

    const cards = getMealCardsList(page).getByRole("listitem");
    await expect(cards).toHaveCount(12);

    const pagination = getPagination(page);
    await expect(pagination.getByText("Page 1 of 2")).toBeVisible();
    await expect(
      pagination.getByRole("link", { name: "Previous page" }),
    ).toHaveAttribute("aria-disabled", "true");

    await pagination.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL("/?category=Chicken&page=2");
    await expect(
      resultsRegion.getByRole("heading", {
        level: 2,
        name: "Found 15 meals (Page 2 of 2)",
      }),
    ).toBeVisible();
    await expect(cards).toHaveCount(3);
    await expect(pagination.getByText("Page 2 of 2")).toBeVisible();
    await expect(
      pagination.getByRole("link", { name: "Page 2" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      pagination.getByRole("link", { name: "Next page" }),
    ).toHaveAttribute("aria-disabled", "true");

    await pagination.getByRole("link", { name: "Previous page" }).click();
    await expect(page).toHaveURL("/?category=Chicken");
    await expect(
      pagination.getByRole("link", { name: "Page 1" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(cards).toHaveCount(12);

    await pagination.getByRole("link", { name: "Page 2" }).click();
    await expect(page).toHaveURL("/?category=Chicken&page=2");
    await expect(cards).toHaveCount(3);

    await page.goto("/?category=Chicken&page=99");
    await expect(
      resultsRegion.getByRole("heading", {
        level: 2,
        name: "Found 15 meals (Page 2 of 2)",
      }),
    ).toBeVisible();
    await expect(cards).toHaveCount(3);
  });

  test("navigates to recipe detail, preserves back link, and handles edge-case fields", async ({
    page,
  }) => {
    await page.goto("/?category=Chicken");
    await page
      .getByRole("link", { name: /Belgian Waterzooi Chicken/ })
      .click();

    await expect(page).toHaveURL(/\/meals\/53466\?from=/);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Belgian Waterzooi Chicken",
      }),
    ).toBeVisible();
    await expect(page.getByText("Cuisine: Belgium")).toBeVisible();

    const ingredientsList = page
      .getByRole("region", { name: "Ingredients" })
      .getByRole("listitem");
    await expect(ingredientsList).toHaveCount(3);
    await expect(ingredientsList.nth(1)).toContainText("Potatoes");
    await expect(ingredientsList.nth(1)).toContainText("100g");
    await expect(ingredientsList.nth(2)).toContainText("Cream");
    await expect(ingredientsList.nth(2)).toContainText("1 1/2 cups");

    await page.getByRole("link", { name: /Back to search results/ }).click();
    await expect(page).toHaveURL("/?category=Chicken");

    // Rich meal: ordered instructions without double numbering, tags, and YouTube link.
    await page.goto("/meals/52772");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Teriyaki Chicken Casserole",
      }),
    ).toBeVisible();

    const instructionsSection = page.getByRole("region", {
      name: "Instructions",
    });
    const steps = instructionsSection.locator("ol > li");
    await expect(steps).toHaveCount(3);
    await expect(steps.nth(0)).toHaveText(
      "Preheat oven to 180°C and grease a baking dish.",
    );

    const tagsList = page.getByRole("list", { name: "Recipe tags" });
    await expect(tagsList.getByRole("listitem")).toHaveText([
      "Meat",
      "Casserole",
    ]);

    const videoSection = page.getByRole("region", { name: "Video Tutorial" });
    const videoFrame = videoSection.locator("iframe");
    await expect(videoFrame).toBeVisible();
    await expect(videoFrame).toHaveAttribute(
      "src",
      "https://www.youtube-nocookie.com/embed/4aZr5hZXP_s",
    );
    await expect(videoFrame).toHaveAttribute(
      "title",
      "Teriyaki Chicken Casserole video tutorial",
    );
    await expect(videoFrame).toHaveAttribute("loading", "lazy");
    await expect(videoFrame).toHaveAttribute(
      "referrerpolicy",
      "strict-origin-when-cross-origin",
    );
    await expect(videoFrame).toHaveAttribute("allowfullscreen", "");

    const directBackLink = page.getByRole("link", { name: /Back to search$/ });
    await expect(directBackLink).toHaveAttribute("href", "/");

    // Sparse meal: no thumbnail fallback, no video section, and single-paragraph instruction (<p>, not <ol>).
    await page.goto("/meals/53603");
    await expect(
      page.getByRole("heading", { level: 1, name: "Classic Crème Brûlée" }),
    ).toBeVisible();
    await expect(page.locator("article img")).toHaveCount(0);
    await expect(page.getByText("No image available")).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Video Tutorial" }),
    ).toHaveCount(0);

    const sparseInstructions = page.getByRole("region", {
      name: "Instructions",
    });
    await expect(sparseInstructions.locator("ol")).toHaveCount(0);
    await expect(sparseInstructions.locator("p")).toContainText(
      "Whisk egg yolks with caster sugar",
    );
  });

  test("renders unmatched empty state, 404 detail states, and upstream error states", async ({
    page,
  }) => {
    await page.goto("/?category=yyy&area=xxx");
    await expect(
      page.getByText("No meals found. Try adjusting your search or filters."),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Clear search and filters" }),
    ).toBeVisible();
    await expect(
      getFilterAside(page).getByRole("link", { name: "Clear all" }),
    ).toBeVisible();

    const notFoundResponse = await page.goto("/meals/5309988");
    expect(notFoundResponse?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "Meal Not Found" }),
    ).toBeVisible();

    const invalidIdResponse = await page.goto("/meals/5309988xxx");
    expect(invalidIdResponse?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "Meal Not Found" }),
    ).toBeVisible();

    const homeErrorResponse = await page.goto("/?search=trigger-upstream-error");
    expect(homeErrorResponse?.status()).toBe(503);
    const homeAlert = getResultsRegion(page).getByRole("alert");
    await expect(homeAlert).toBeVisible();
    await expect(
      homeAlert.getByRole("heading", {
        level: 2,
        name: "Unable to load recipes",
      }),
    ).toBeVisible();

    const detailErrorResponse = await page.goto("/meals/9999999");
    expect(detailErrorResponse?.status()).toBe(503);
    await expect(
      page.getByRole("heading", { level: 1, name: "Unable to load recipe" }),
    ).toBeVisible();
  });

  test("renders custom 404 page, enforces /api/health contract, and rejects unsafe ?from open redirects", async ({
    page,
    request,
  }) => {
    const custom404Response = await page.goto("/does-not-exist");
    expect(custom404Response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "Page Not Found" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Back to Home" }).click();
    await expect(page).toHaveURL("/");

    const healthGet = await request.get("/api/health");
    expect(healthGet.status()).toBe(200);
    expect(healthGet.headers()["cache-control"]).toContain("no-store");
    const healthPayload = (await healthGet.json()) as {
      status: string;
      timestamp: string;
    };
    expect(healthPayload.status).toBe("ok");
    expect(Number.isNaN(Date.parse(healthPayload.timestamp))).toBe(false);

    const healthPost = await request.post("/api/health");
    expect(healthPost.status()).toBe(405);
    expect(healthPost.headers().allow).toBe("GET");
    expect(await healthPost.json()).toEqual({ error: "Method Not Allowed" });

    for (const unsafeFrom of ["//evil.example", "https://evil.example"]) {
      await page.goto(
        `/meals/52772?from=${encodeURIComponent(unsafeFrom)}`,
      );
      await expect(
        page.getByRole("link", { name: /^Back to search$/ }),
      ).toHaveAttribute("href", "/");
    }
  });

  test("recovers from transient homepage and detail upstream errors via Try again and resets via Clear search and filters", async ({
    page,
  }, testInfo) => {
    await page.goto(`/?search=${createTransientSearchQuery(testInfo)}`);

    const resultsRegion = getResultsRegion(page);
    const homeAlert = resultsRegion.getByRole("alert");
    await expect(
      homeAlert.getByRole("heading", {
        level: 2,
        name: "Unable to load recipes",
      }),
    ).toBeVisible();

    await homeAlert.getByRole("link", { name: "Try again" }).click();
    await expect(
      resultsRegion.getByRole("heading", { level: 2, name: "Found 1 meal" }),
    ).toBeVisible();
    await expect(
      resultsRegion.getByRole("link", { name: /Antiguan Pepperpot Chicken/ }),
    ).toBeVisible();

    await page.goto("/?search=trigger-upstream-error");
    await resultsRegion
      .getByRole("link", { name: "Clear search and filters" })
      .click();
    await expect(page).toHaveURL("/");

    const transientId = createTransientMealId(testInfo);
    const detailErrorResponse = await page.goto(
      `/meals/${transientId}?from=${encodeURIComponent("/?category=Chicken")}`,
    );
    expect(detailErrorResponse?.status()).toBe(503);
    await expect(
      page.getByRole("heading", { level: 1, name: "Unable to load recipe" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Try again" }).click();
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Teriyaki Chicken Casserole",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Back to search results/ }),
    ).toHaveAttribute("href", "/?category=Chicken");
  });

  test("supports keyboard navigation with skip link, preserves draft search and scroll position, and exposes SSR cache headers and delayed loading state", async ({
    page,
  }, testInfo) => {
    await page.goto("/");

    // Skip-to-main-content link moves keyboard focus to #main-content.
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "Skip to main content" });
    await expect(skipLink).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();

    // Enter submits search input and Space toggles filter checkboxes.
    const searchbox = getSearchbox(page);
    await searchbox.focus();
    await searchbox.fill("Chicken");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/?search=Chicken");

    const chickenCheckbox = getCategoryGroup(page).getByRole("checkbox", {
      name: "Chicken",
    });
    await chickenCheckbox.focus();
    await page.keyboard.press("Space");
    await expect(page).toHaveURL("/?search=Chicken&category=Chicken");

    // Scroll preservation on filter toggle (router.push(..., { scroll: false })).
    await page.goto("/?category=Chicken");
    await page.evaluate(() => window.scrollTo(0, 220));
    await getCategoryGroup(page).getByRole("checkbox", { name: "Beef" }).check();
    await expect(page).toHaveURL(/category=Beef/);
    const scrollAfterToggle = await page.evaluate(() => window.scrollY);
    expect(scrollAfterToggle).toBeGreaterThan(150);

    // Draft search text typed without submitting is preserved when toggling a filter.
    await page.goto("/");
    await getSearchbox(page).fill("Waterzooi");
    await getAreaGroup(page).getByRole("checkbox", { name: "Belgian" }).check();
    await expect(page).toHaveURL("/?search=Waterzooi&area=Belgian");
    const resultsRegion = getResultsRegion(page);
    await expect(
      resultsRegion.getByRole("heading", { level: 2, name: "Found 1 meal" }),
    ).toBeVisible();

    // SSR Cache-Control and baseline security headers across healthy and failure responses.
    const homeHeaders = (await page.goto("/"))?.headers() ?? {};
    expect(homeHeaders["cache-control"]).toBe(
      "public, s-maxage=3600, stale-while-revalidate=86400",
    );
    expect(homeHeaders["netlify-cdn-cache-control"]).toBe(
      "public, durable, s-maxage=3600, stale-while-revalidate=86400",
    );
    expect(homeHeaders["x-content-type-options"]).toBe("nosniff");
    expect(homeHeaders["referrer-policy"]).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(homeHeaders["permissions-policy"]).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
    expect(homeHeaders["x-frame-options"]).toBe("DENY");

    const activeHeaders =
      (await page.goto("/?category=Chicken"))?.headers() ?? {};
    expect(activeHeaders["cache-control"]).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    expect(activeHeaders["netlify-cdn-cache-control"]).toBe(
      "public, durable, s-maxage=60, stale-while-revalidate=300",
    );

    const detailHeaders = (await page.goto("/meals/52772"))?.headers() ?? {};
    expect(detailHeaders["cache-control"]).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    expect(detailHeaders["netlify-cdn-cache-control"]).toBe(
      "public, durable, s-maxage=60, stale-while-revalidate=300",
    );

    for (const uncachedPath of [
      "/meals/5309988",
      "/meals/9999999",
      "/?search=trigger-upstream-error",
    ]) {
      const headers = (await page.goto(uncachedPath))?.headers() ?? {};
      expect(headers["cache-control"]).toBe("no-store");
      expect(headers["netlify-cdn-cache-control"]).toBeUndefined();
    }

    // Delayed route-loading indicator (> 150ms) sets aria-busy and Loading page... status.
    await page.goto("/");
    const slowQuery = createSlowSearchQuery(testInfo);
    await getSearchbox(page).fill(slowQuery);
    await page.getByRole("button", { name: "Search" }).click();

    await expect(page.locator('main[aria-busy="true"]')).toBeVisible();
    await expect(
      resultsRegion,
    ).toHaveAttribute("aria-busy", "true");
    await expect(page.getByText("Loading page...")).toBeAttached();

    await expect(
      resultsRegion.getByRole("heading", { level: 2, name: "Found 1 meal" }),
    ).toBeVisible();
    await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
    await expect(resultsRegion).not.toHaveAttribute("aria-busy", "true");
  });

  test("renders dynamic page titles and deduplicated meta descriptions", async ({
    page,
  }) => {
    const defaultDescription =
      "Search and discover delicious meals from around the world. Browse recipes by category, cuisine, and ingredients.";

    await page.goto("/");
    await expect(page).toHaveTitle("Recipe Finder");
    await expect(page.locator('meta[name="description"]')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      defaultDescription,
    );

    await page.goto("/?category=Beef&category=Chicken&area=Belgian");
    await expect(page).toHaveTitle(
      "Beef, Chicken, Belgian Recipes - Recipe Finder",
    );
    await expect(page.locator('meta[name="description"]')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      defaultDescription,
    );

    await page.goto("/?search=Chicken");
    await expect(page).toHaveTitle("Chicken Recipes - Recipe Finder");
    await expect(page.locator('meta[name="description"]')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Search and discover delicious Chicken recipes from around the world. Browse recipes by category, cuisine, and ingredients.",
    );

    await page.goto("/?category=Chicken&page=2");
    await expect(page).toHaveTitle(
      "Chicken Recipes (Page 2) - Recipe Finder",
    );

    await page.goto("/meals/52772");
    await expect(page).toHaveTitle("Teriyaki Chicken Casserole - Recipe Finder");
    await expect(page.locator('meta[name="description"]')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Learn how to make Teriyaki Chicken Casserole. Chicken recipe from Japanese cuisine. View ingredients, instructions, and video tutorial.",
    );

    await page.goto("/meals/53466");
    await expect(page).toHaveTitle("Belgian Waterzooi Chicken - Recipe Finder");
    await expect(page.locator('meta[name="description"]')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Learn how to make Belgian Waterzooi Chicken. Chicken recipe from Belgium cuisine. View ingredients and instructions.",
    );

    await page.goto("/meals/5309988");
    await expect(page).toHaveTitle("Meal Not Found - Recipe Finder");
  });
});

test.describe("Mobile viewport (320×640) & WCAG 1.4.10 reflow (JavaScript enabled)", () => {
  test.use({
    javaScriptEnabled: true,
    viewport: { width: 320, height: 640 },
  });

  test.beforeEach(async ({ page }) => {
    await stubNextImages(page);
    await stubYoutubeEmbeds(page);
  });

  test("collapses filters on mount, updates active summary count, and avoids horizontal overflow", async ({
    page,
  }) => {
    await page.goto("/");

    const filterAside = getFilterAside(page);
    const filterDetails = filterAside.locator("details");
    const summary = filterDetails.locator("summary");

    await expect(summary).toBeVisible();
    await expect(filterDetails).not.toHaveAttribute("open", "");

    await summary.click();
    await expect(filterDetails).toHaveAttribute("open", "");

    await getCategoryGroup(page)
      .getByRole("checkbox", { name: "Chicken" })
      .check();
    await expect(page).toHaveURL("/?category=Chicken");
    await expect(summary).toContainText("Filters (1 active)");

    await expectNoHorizontalOverflow(page);

    await page.goto("/meals/52772");
    await expectNoHorizontalOverflow(page);
  });
});

test.describe("Automated WCAG 2.2 AA accessibility audits (JavaScript enabled)", () => {
  test.beforeEach(async ({ page }) => {
    await stubNextImages(page);
    await stubYoutubeEmbeds(page);
  });

  for (const routeCase of AXE_AUDIT_ROUTES) {
    test(`has zero WCAG 2.2 AA violations on ${routeCase.label}`, async ({
      page,
    }) => {
      const response = await page.goto(routeCase.path);
      expect(response?.status()).toBe(routeCase.expectedStatus);
      await expectAccessiblePage(page);
    });
  }
});
