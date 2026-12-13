import { expect, test, type Page, type Response } from "@playwright/test";
import {
  AXE_AUDIT_ROUTES,
  createTransientSearchQuery,
  expectAccessiblePage,
  expectNoHorizontalOverflow,
  getActiveFilters,
  getAreaGroup,
  getCategoryGroup,
  getFilterAside,
  getPagination,
  getResultsRegion,
  getSearchbox,
  stubNextImages,
  stubYoutubeEmbeds,
} from "./helpers";

/**
 * Loads an unhydrated SSR route with Chromium script execution disabled so
 * `<noscript>` fallback controls are parsed into the DOM, then re-enables
 * script execution solely for `@axe-core/playwright` and unwraps parsed
 * `<noscript>` children in place so axe inspects those controls directly.
 */
async function gotoWithoutScriptsForAxe(
  page: Page,
  path: string,
): Promise<Response | null> {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Emulation.setScriptExecutionDisabled", { value: true });
    const response = await page.goto(path);
    await cdp.send("Emulation.setScriptExecutionDisabled", { value: false });
    await page.evaluate(() => {
      for (const element of Array.from(document.querySelectorAll("noscript"))) {
        element.replaceWith(...Array.from(element.childNodes));
      }
    });
    return response;
  } finally {
    await cdp.detach();
  }
}

test.describe("Progressive enhancement (JavaScript disabled)", () => {
  test.use({ javaScriptEnabled: false });

  test.beforeEach(async ({ page }) => {
    await stubNextImages(page);
    await stubYoutubeEmbeds(page);
  });

  test("renders desktop filters open with interactive noscript Apply Filters button", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(getFilterAside(page).locator("details")).toHaveAttribute(
      "open",
      "",
    );
    const applyFiltersButton = page.getByRole("button", {
      name: "Apply Filters",
    });
    await expect(applyFiltersButton).toBeVisible();
    await expect(applyFiltersButton).toBeEnabled();
  });

  test("submits cross-element ADR-002 GET form via Search button without JavaScript", async ({
    page,
  }) => {
    await page.goto("/");

    await getSearchbox(page).fill("Chicken");
    await getCategoryGroup(page)
      .getByRole("checkbox", { name: "Chicken" })
      .check();
    await getCategoryGroup(page)
      .getByRole("checkbox", { name: "Beef" })
      .check();
    await getAreaGroup(page)
      .getByRole("checkbox", { name: "Belgian" })
      .check();
    await getAreaGroup(page)
      .getByRole("checkbox", { name: "Antiguan, Barbudan" })
      .check();

    await page.getByRole("button", { name: "Search" }).click();

    await expect(page).toHaveURL(/search=Chicken/);
    await expect(page).toHaveURL(/category=Chicken/);
    await expect(page).toHaveURL(/category=Beef/);
    await expect(page).toHaveURL(/area=Belgian/);
    await expect(page).toHaveURL(/Antiguan/);

    const resultsRegion = getResultsRegion(page);
    await expect(
      resultsRegion.getByRole("heading", { level: 2, name: "Found 2 meals" }),
    ).toBeVisible();
    await expect(
      resultsRegion.getByRole("link", { name: /Antiguan Pepperpot Chicken/ }),
    ).toBeVisible();
    await expect(
      resultsRegion.getByRole("link", { name: /Belgian Waterzooi Chicken/ }),
    ).toBeVisible();
  });

  test("submits cross-element ADR-002 GET form via noscript Apply Filters button and supports links without JavaScript", async ({
    page,
  }) => {
    await page.goto("/");

    await getSearchbox(page).fill("Chicken");
    await getCategoryGroup(page)
      .getByRole("checkbox", { name: "Chicken" })
      .check();
    await getAreaGroup(page)
      .getByRole("checkbox", { name: "Belgian" })
      .check();

    await page.getByRole("button", { name: "Apply Filters" }).click();

    await expect(page).toHaveURL(/search=Chicken/);
    await expect(page).toHaveURL(/category=Chicken/);
    await expect(page).toHaveURL(/area=Belgian/);

    const resultsRegion = getResultsRegion(page);
    await expect(
      resultsRegion.getByRole("heading", { level: 2, name: "Found 1 meal" }),
    ).toBeVisible();
    await expect(
      resultsRegion.getByRole("link", { name: /Belgian Waterzooi Chicken/ }),
    ).toBeVisible();

    const activeFilters = getActiveFilters(page);
    await activeFilters
      .getByRole("link", { name: "Remove Area: Belgian" })
      .click();
    await expect(page).toHaveURL("/?search=Chicken&category=Chicken");

    await activeFilters.getByRole("link", { name: "Clear all" }).click();
    await expect(page).toHaveURL("/?search=Chicken");

    // Pagination and detail navigation with preserved back link without JS.
    await page.goto("/?category=Chicken");
    const pagination = getPagination(page);
    await pagination.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL("/?category=Chicken&page=2");
    await expect(
      resultsRegion.getByRole("heading", {
        level: 2,
        name: "Found 15 meals (Page 2 of 2)",
      }),
    ).toBeVisible();

    await resultsRegion
      .getByRole("link", { name: /Roast Lemon Chicken/ })
      .click();
    await expect(page).toHaveURL(/\/meals\/53511\?from=/);
    await page.getByRole("link", { name: /Back to search results/ }).click();
    await expect(page).toHaveURL("/?category=Chicken&page=2");

    await pagination.getByRole("link", { name: "Previous page" }).click();
    await expect(page).toHaveURL("/?category=Chicken");
    await pagination.getByRole("link", { name: "Page 2" }).click();
    await expect(page).toHaveURL("/?category=Chicken&page=2");
  });

  test("recovers from transient upstream error via Try again and serves custom 404 without JavaScript", async ({
    page,
  }, testInfo) => {
    await page.goto(`/?search=${createTransientSearchQuery(testInfo)}`);

    const resultsRegion = getResultsRegion(page);
    const alert = resultsRegion.getByRole("alert");
    await expect(
      alert.getByRole("heading", {
        level: 2,
        name: "Unable to load recipes",
      }),
    ).toBeVisible();

    await alert.getByRole("link", { name: "Try again" }).click();
    await expect(
      resultsRegion.getByRole("heading", { level: 2, name: "Found 1 meal" }),
    ).toBeVisible();
    await expect(
      resultsRegion.getByRole("link", { name: /Antiguan Pepperpot Chicken/ }),
    ).toBeVisible();

    const notFoundResponse = await page.goto("/does-not-exist");
    expect(notFoundResponse?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "Page Not Found" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Back to Home" }).click();
    await expect(page).toHaveURL("/");
  });

  test("renders dynamic SSR titles and deduplicated meta descriptions without JavaScript", async ({
    page,
  }) => {
    await page.goto("/?category=Beef&category=Chicken&area=Belgian");
    await expect(page).toHaveTitle(
      "Beef, Chicken, Belgian Recipes - Recipe Finder",
    );
    await expect(page.locator('meta[name="description"]')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Search and discover delicious meals from around the world. Browse recipes by category, cuisine, and ingredients.",
    );

    await page.goto("/meals/52772");
    await expect(page).toHaveTitle("Teriyaki Chicken Casserole - Recipe Finder");
    await expect(page.locator('meta[name="description"]')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Learn how to make Teriyaki Chicken Casserole. Chicken recipe from Japanese cuisine. View ingredients, instructions, and video tutorial.",
    );
    const videoSection = page.getByRole("region", { name: "Video Tutorial" });
    await expect(videoSection.locator("iframe")).toHaveAttribute(
      "src",
      "https://www.youtube-nocookie.com/embed/4aZr5hZXP_s",
    );
    const fallbackLink = videoSection.getByRole("link", {
      name: /Watch on YouTube/,
    });
    await expect(fallbackLink).toBeVisible();
    await expect(fallbackLink).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=4aZr5hZXP_s",
    );
    await expect(fallbackLink).toHaveAttribute("target", "_blank");
    await expect(fallbackLink).toHaveAttribute("rel", "noopener noreferrer");
  });
});

test.describe("Mobile viewport (320×640) & WCAG 1.4.10 reflow (JavaScript disabled)", () => {
  test.use({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 640 },
  });

  test.beforeEach(async ({ page }) => {
    await stubNextImages(page);
    await stubYoutubeEmbeds(page);
  });

  test("toggles native details summary and preserves zero horizontal overflow", async ({
    page,
  }) => {
    await page.goto("/");

    const filterAside = getFilterAside(page);
    const filterDetails = filterAside.locator("details");
    const summary = filterDetails.locator("summary");

    await expect(summary).toBeVisible();
    await expect(summary).toContainText("Filters");
    await expect(filterDetails).toHaveAttribute("open", "");

    await summary.click();
    await expect(filterDetails).not.toHaveAttribute("open", "");

    await summary.click();
    await expect(filterDetails).toHaveAttribute("open", "");

    await expectNoHorizontalOverflow(page);

    await page.goto("/?category=Chicken");
    await expectNoHorizontalOverflow(page);

    await page.goto("/meals/52772");
    await expectNoHorizontalOverflow(page);
  });
});

test.describe("Automated WCAG 2.2 AA accessibility audits (JavaScript disabled)", () => {
  test.beforeEach(async ({ page }) => {
    await stubNextImages(page);
    await stubYoutubeEmbeds(page);
  });

  for (const routeCase of AXE_AUDIT_ROUTES) {
    test(`has zero WCAG 2.2 AA violations on ${routeCase.label} without JavaScript`, async ({
      page,
    }) => {
      const response = await gotoWithoutScriptsForAxe(page, routeCase.path);
      expect(response?.status()).toBe(routeCase.expectedStatus);
      if (routeCase.path === "/" || routeCase.path.startsWith("/?")) {
        await expect(
          page.getByRole("button", { name: "Apply Filters" }),
        ).toBeVisible();
      }
      await expectAccessiblePage(page);
    });
  }
});
