import { expect, test } from "@playwright/test";
import {
  AXE_AUDIT_ROUTES,
  expectAccessiblePage,
  expectNoHorizontalOverflow,
  getAreaGroup,
  getCategoryGroup,
  getFilterAside,
  getResultsRegion,
  stubNextImages,
} from "./helpers";

test.describe("Core user journeys (JavaScript enabled)", () => {
  test.beforeEach(async ({ page }) => {
    await stubNextImages(page);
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

    await page
      .getByRole("searchbox", { name: "Search for meals" })
      .fill("Chicken");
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

    const mealCards = resultsRegion.locator("ul").nth(1).getByRole("listitem");
    await expect(mealCards).toHaveCount(2);
    await expect(
      resultsRegion.getByRole("link", { name: /Antiguan Pepperpot Chicken/ }),
    ).toBeVisible();
    await expect(
      resultsRegion.getByRole("link", { name: /Belgian Waterzooi Chicken/ }),
    ).toBeVisible();

    const activeFilters = page.getByRole("list", { name: "Active filters" });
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
    const headings = resultsRegion.locator("ul").nth(1).getByRole("heading", {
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

    const cards = resultsRegion.locator("ul").nth(1).getByRole("listitem");
    await expect(cards).toHaveCount(12);

    const pagination = page.getByRole("navigation", { name: "Pagination" });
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
      pagination.getByRole("link", { name: "Next page" }),
    ).toHaveAttribute("aria-disabled", "true");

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

    const youtubeLink = page.getByRole("link", { name: /Watch on YouTube/ });
    await expect(youtubeLink).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=4aZr5hZXP_s",
    );
    await expect(youtubeLink).toHaveAttribute("target", "_blank");
    await expect(youtubeLink).toHaveAttribute("rel", "noopener noreferrer");

    const directBackLink = page.getByRole("link", { name: /Back to search$/ });
    await expect(directBackLink).toHaveAttribute("href", "/");

    // Sparse meal: no thumbnail fallback and single-paragraph instruction (<p>, not <ol>).
    await page.goto("/meals/53603");
    await expect(
      page.getByRole("heading", { level: 1, name: "Classic Crème Brûlée" }),
    ).toBeVisible();
    await expect(page.locator("article img")).toHaveCount(0);
    await expect(page.getByText("No image available")).toBeVisible();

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

    await page.goto("/?search=trigger-upstream-error");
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
});

test.describe("Mobile viewport (320×640) & WCAG 1.4.10 reflow (JavaScript enabled)", () => {
  test.use({
    javaScriptEnabled: true,
    viewport: { width: 320, height: 640 },
  });

  test.beforeEach(async ({ page }) => {
    await stubNextImages(page);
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
