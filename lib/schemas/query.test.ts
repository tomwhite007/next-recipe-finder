/** @jest-environment node */

import {
  MAX_FILTER_VALUES,
  MAX_FILTER_VALUE_LENGTH,
  MAX_SEARCH_LENGTH,
  parseSearchParams,
} from "./query";

describe("parseSearchParams", () => {
  it("returns clean defaults for an empty query", () => {
    expect(parseSearchParams({})).toEqual({
      search: "",
      categories: [],
      areas: [],
      page: 1,
      hasActiveQuery: false,
    });
  });

  it("normalises whitespace-only search queries to empty without marking the query active", () => {
    expect(parseSearchParams({ search: "   \t\n  " })).toEqual({
      search: "",
      categories: [],
      areas: [],
      page: 1,
      hasActiveQuery: false,
    });
  });

  it("takes the first entry when search is supplied as an array and trims whitespace", () => {
    const result = parseSearchParams({
      search: ["  pasta  ", "chicken"],
    });

    expect(result.search).toBe("pasta");
    expect(result.hasActiveQuery).toBe(true);
  });

  it("truncates search queries exceeding MAX_SEARCH_LENGTH", () => {
    const overlong = `  ${"a".repeat(MAX_SEARCH_LENGTH + 25)}  `;
    const result = parseSearchParams({ search: overlong });

    expect(result.search).toHaveLength(MAX_SEARCH_LENGTH);
    expect(result.search).toBe("a".repeat(MAX_SEARCH_LENGTH));
  });

  it("normalises single and repeated category and area values", () => {
    const result = parseSearchParams({
      category: "  Beef ",
      area: ["Italian", " Japanese "],
    });

    expect(result.categories).toEqual(["Beef"]);
    expect(result.areas).toEqual(["Italian", "Japanese"]);
    expect(result.hasActiveQuery).toBe(true);
  });

  it("deduplicates category and area filters case-insensitively whilst preserving first-seen casing", () => {
    const result = parseSearchParams({
      category: ["Beef", "beef", "Chicken", "BEEF", "chicken"],
      area: ["british", "British", "French", "FRENCH"],
    });

    expect(result.categories).toEqual(["Beef", "Chicken"]);
    expect(result.areas).toEqual(["british", "French"]);
  });

  it("discards blank entries and entries exceeding MAX_FILTER_VALUE_LENGTH", () => {
    const exactLimit = "c".repeat(MAX_FILTER_VALUE_LENGTH);
    const tooLong = "d".repeat(MAX_FILTER_VALUE_LENGTH + 1);

    const result = parseSearchParams({
      category: ["", "   ", exactLimit, tooLong, "Dessert"],
      area: ["\t", tooLong],
    });

    expect(result.categories).toEqual([exactLimit, "Dessert"]);
    expect(result.areas).toEqual([]);
    expect(result.hasActiveQuery).toBe(true);
  });

  it("caps filter arrays at MAX_FILTER_VALUES", () => {
    const categories = Array.from(
      { length: MAX_FILTER_VALUES + 10 },
      (_, index) => `Category-${index + 1}`,
    );
    const areas = Array.from(
      { length: MAX_FILTER_VALUES + 5 },
      (_, index) => `Area-${index + 1}`,
    );

    const result = parseSearchParams({ category: categories, area: areas });

    expect(result.categories).toHaveLength(MAX_FILTER_VALUES);
    expect(result.categories[0]).toBe("Category-1");
    expect(result.categories[MAX_FILTER_VALUES - 1]).toBe(
      `Category-${MAX_FILTER_VALUES}`,
    );
    expect(result.areas).toHaveLength(MAX_FILTER_VALUES);
  });

  it("parses valid positive integer page values and handles arrays", () => {
    expect(parseSearchParams({ page: "1" }).page).toBe(1);
    expect(parseSearchParams({ page: "3" }).page).toBe(3);
    expect(parseSearchParams({ page: " 42 " }).page).toBe(42);
    expect(parseSearchParams({ page: ["2", "5"] }).page).toBe(2);
  });

  it("falls back to page 1 for invalid, non-positive, non-integer, or overflowing page values", () => {
    const invalidPages = [
      "0",
      "-5",
      "1.5",
      "2abc",
      "abc",
      "",
      "   ",
      "9007199254740993",
      undefined,
    ];

    for (const page of invalidPages) {
      expect(parseSearchParams({ page }).page).toBe(1);
    }
  });

  it("sets hasActiveQuery accurately across parameter combinations", () => {
    expect(parseSearchParams({ page: "2" }).hasActiveQuery).toBe(false);
    expect(parseSearchParams({ search: "curry" }).hasActiveQuery).toBe(true);
    expect(parseSearchParams({ category: "Seafood" }).hasActiveQuery).toBe(
      true,
    );
    expect(parseSearchParams({ area: "Thai" }).hasActiveQuery).toBe(true);
  });

  it("ignores non-string array entries and non-object inputs cleanly without throwing", () => {
    const withNonStringItem = parseSearchParams({
      category: [123 as unknown as string, "Beef"],
    });
    expect(withNonStringItem.categories).toEqual(["Beef"]);

    const fromMalformedInput = parseSearchParams(
      null as unknown as Record<string, string | string[] | undefined>,
    );
    expect(fromMalformedInput).toEqual({
      search: "",
      categories: [],
      areas: [],
      page: 1,
      hasActiveQuery: false,
    });
  });
});
