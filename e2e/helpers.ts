import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";

// 1×1 transparent PNG used to satisfy /_next/image requests completely offline.
const PNG_1X1_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

export interface AuditRouteCase {
  label: string;
  path: string;
  expectedStatus: number;
}

export const AXE_AUDIT_ROUTES: readonly AuditRouteCase[] = [
  { label: "default homepage", path: "/", expectedStatus: 200 },
  {
    label: "filtered and paginated results",
    path: "/?category=Chicken",
    expectedStatus: 200,
  },
  {
    label: "unmatched empty state",
    path: "/?category=yyy&area=xxx",
    expectedStatus: 200,
  },
  {
    label: "valid recipe detail",
    path: "/meals/52772",
    expectedStatus: 200,
  },
  {
    label: "404 recipe detail",
    path: "/meals/5309988",
    expectedStatus: 404,
  },
  {
    label: "homepage upstream error",
    path: "/?search=trigger-upstream-error",
    expectedStatus: 503,
  },
  {
    label: "detail 503 upstream error",
    path: "/meals/9999999",
    expectedStatus: 503,
  },
  {
    label: "custom 404 page",
    path: "/does-not-exist",
    expectedStatus: 404,
  },
];

export async function stubNextImages(page: Page): Promise<void> {
  await page.route("**/_next/image*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: PNG_1X1_BUFFER,
    });
  });
}

export async function stubYoutubeEmbeds(page: Page): Promise<void> {
  await page.route("https://www.youtube-nocookie.com/embed/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: "<!DOCTYPE html><html lang=\"en\"><head><title>YouTube video preview</title></head><body><p>Embedded video preview</p></body></html>",
    });
  });
}

export async function expectAccessiblePage(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const noOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(noOverflow).toBe(true);
}

export function getFilterAside(page: Page): Locator {
  return page.getByRole("complementary", { name: "Filter meals" });
}

export function getResultsRegion(page: Page): Locator {
  return page.getByRole("region", { name: "Search results" });
}

export function getCategoryGroup(page: Page): Locator {
  return page.getByRole("group", { name: "Category" });
}

export function getAreaGroup(page: Page): Locator {
  return page.getByRole("group", { name: "Cuisine / Area" });
}

export function getSearchbox(page: Page): Locator {
  return page.getByRole("searchbox", { name: "Search for meals" });
}

export function getActiveFilters(page: Page): Locator {
  return page.getByRole("list", { name: "Active filters" });
}

export function getPagination(page: Page): Locator {
  return page.getByRole("navigation", { name: "Pagination" });
}

export function getMealCardsList(page: Page): Locator {
  return getResultsRegion(page).locator(":scope > ul:not([aria-label])");
}

function createUniqueSuffix(testInfo: TestInfo): string {
  return `${Date.now()}-${testInfo.workerIndex}-${Math.floor(Math.random() * 10000)}`;
}

export function createTransientSearchQuery(testInfo: TestInfo): string {
  return `transient-error-${createUniqueSuffix(testInfo)}`;
}

export function createSlowSearchQuery(testInfo: TestInfo): string {
  return `slow-search-${createUniqueSuffix(testInfo)}`;
}

export function createTransientMealId(testInfo: TestInfo): string {
  const uniqueDigits = `${String(Date.now()).slice(-6)}${String(testInfo.workerIndex).padStart(2, "0")}`;
  return `9999${uniqueDigits}`;
}
