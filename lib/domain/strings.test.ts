/** @jest-environment node */

import { dedupeStringsCaseInsensitive } from "./strings";

describe("dedupeStringsCaseInsensitive", () => {
  it("trims entries, skips non-strings and blanks, and preserves first-seen casing", () => {
    expect(
      dedupeStringsCaseInsensitive([
        null,
        123,
        "   ",
        " Beef ",
        "beef",
        "Chicken",
        "CHICKEN",
        undefined,
        "Seafood",
      ]),
    ).toEqual(["Beef", "Chicken", "Seafood"]);
  });

  it("drops entries exceeding maxLength and stops at maxItems", () => {
    expect(
      dedupeStringsCaseInsensitive(
        ["ok", "too-long", "fine", "extra"],
        { maxLength: 4, maxItems: 2 },
      ),
    ).toEqual(["ok", "fine"]);
  });

  it("returns an empty array when maxItems is zero or input is empty", () => {
    expect(dedupeStringsCaseInsensitive([])).toEqual([]);
    expect(
      dedupeStringsCaseInsensitive(["Beef", "Chicken"], { maxItems: 0 }),
    ).toEqual([]);
  });
});
