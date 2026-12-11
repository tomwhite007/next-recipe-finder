/** @jest-environment node */

import { DEFAULT_PAGE_SIZE, paginateItems } from "./pagination";

describe("paginateItems", () => {
  const makeItems = (count: number) =>
    Array.from({ length: count }, (_, index) => index + 1);

  it("uses 12 as the default page size", () => {
    expect(DEFAULT_PAGE_SIZE).toBe(12);
  });

  it("returns empty items and zero totalPages for an empty list", () => {
    expect(paginateItems([], 1)).toEqual({
      items: [],
      totalItems: 0,
      currentPage: 1,
      totalPages: 0,
    });
    expect(paginateItems([], 5)).toEqual({
      items: [],
      totalItems: 0,
      currentPage: 1,
      totalPages: 0,
    });
  });

  it("handles exact boundary item counts cleanly (1, 12, 13, 24, 25)", () => {
    expect(paginateItems(makeItems(1), 1)).toEqual({
      items: [1],
      totalItems: 1,
      currentPage: 1,
      totalPages: 1,
    });

    const twelve = paginateItems(makeItems(12), 1);
    expect(twelve.totalPages).toBe(1);
    expect(twelve.items).toHaveLength(12);

    const thirteen = paginateItems(makeItems(13), 2);
    expect(thirteen).toEqual({
      items: [13],
      totalItems: 13,
      currentPage: 2,
      totalPages: 2,
    });

    const twentyFour = paginateItems(makeItems(24), 2);
    expect(twentyFour.totalPages).toBe(2);
    expect(twentyFour.items).toEqual(makeItems(24).slice(12, 24));

    const twentyFive = paginateItems(makeItems(25), 3);
    expect(twentyFive).toEqual({
      items: [25],
      totalItems: 25,
      currentPage: 3,
      totalPages: 3,
    });
  });

  it("slices first, middle, and last pages accurately", () => {
    const items = makeItems(30);

    expect(paginateItems(items, 1, 10).items).toEqual(items.slice(0, 10));
    expect(paginateItems(items, 2, 10).items).toEqual(items.slice(10, 20));
    expect(paginateItems(items, 3, 10).items).toEqual(items.slice(20, 30));
  });

  it("clamps out-of-range high, zero, negative, NaN, Infinity, and fractional page numbers", () => {
    const items = makeItems(25);

    expect(paginateItems(items, 99).currentPage).toBe(3);
    expect(paginateItems(items, 99).items).toEqual([25]);

    for (const invalidPage of [0, -1, -100, Number.NaN, Infinity, 1.5]) {
      const result = paginateItems(items, invalidPage);
      expect(result.currentPage).toBe(1);
      expect(result.items).toEqual(items.slice(0, 12));
    }
  });

  it("throws a RangeError when pageSize is not a positive integer", () => {
    for (const invalidSize of [0, -1, 1.5, Number.NaN, Infinity]) {
      expect(() => paginateItems([1, 2, 3], 1, invalidSize)).toThrow(
        RangeError,
      );
    }
  });
});
