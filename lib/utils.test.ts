/** @jest-environment node */

import { buildFilterUrl, getSafeReturnPath, removeFromArray } from "./utils";

describe("buildFilterUrl", () => {
  it("returns '/' without a trailing question mark when no parameters are active", () => {
    expect(buildFilterUrl({})).toBe("/");
    expect(
      buildFilterUrl({
        searchQuery: "   ",
        categories: ["", "  "],
        areas: ["   "],
      }),
    ).toBe("/");
  });

  it("omits page 1, zero, negative, fractional, and NaN page numbers", () => {
    for (const page of [1, 0, -1, 1.5, Number.NaN]) {
      expect(buildFilterUrl({ searchQuery: "pasta", page })).toBe(
        "/?search=pasta",
      );
    }
  });

  it("includes page when greater than 1 and trims search, categories, and areas", () => {
    expect(
      buildFilterUrl({
        searchQuery: "  pasta  ",
        categories: [" Beef ", "", "Chicken"],
        areas: [" Italian ", "  "],
        page: 2,
      }),
    ).toBe("/?search=pasta&category=Beef&category=Chicken&area=Italian&page=2");
  });
});

describe("removeFromArray", () => {
  it("returns a new array without the matching item whilst keeping the input unchanged", () => {
    const source = ["Beef", "Chicken", "Seafood"];
    const result = removeFromArray(source, "Chicken");

    expect(result).toEqual(["Beef", "Seafood"]);
    expect(source).toEqual(["Beef", "Chicken", "Seafood"]);
  });

  it("returns a shallow copy when the item is not present", () => {
    const source = ["Italian", "French"];
    const result = removeFromArray(source, "Japanese");

    expect(result).toEqual(["Italian", "French"]);
    expect(result).not.toBe(source);
  });
});

describe("getSafeReturnPath", () => {
  it("accepts '/' and canonicalises valid root query return paths", () => {
    expect(getSafeReturnPath("/")).toBe("/");
    expect(
      getSafeReturnPath(
        "/?search=%20pasta%20&category=Beef&category=beef&category=Chicken&area=Italian&page=2",
      ),
    ).toBe("/?search=pasta&category=Beef&category=Chicken&area=Italian&page=2");
  });

  it("canonicalises page=1, strips fragments, and strips unknown parameters down to '/'", () => {
    expect(getSafeReturnPath("/?page=1")).toBe("/");
    expect(getSafeReturnPath("/?unknown=1&page=abc")).toBe("/");
    expect(getSafeReturnPath("/?")).toBe("/");
    expect(getSafeReturnPath("/?search=pasta#results")).toBe("/?search=pasta");
  });

  it("rejects arrays, undefined, control characters, open-redirect attempts, and non-root paths", () => {
    const unsafeInputs: Array<string | string[] | undefined> = [
      undefined,
      ["/?search=pasta"],
      "//evil.com",
      "//evil.com/?search=pasta",
      "/\\evil.com",
      "https://evil.com/?search=pasta",
      "javascript:alert(1)",
      "/\t?search=pasta",
      "/?search=pasta\n",
      "/meals/52772",
      "/meals/52772?search=pasta",
      "search=pasta",
    ];

    for (const input of unsafeInputs) {
      expect(getSafeReturnPath(input)).toBe("/");
    }
  });
});
