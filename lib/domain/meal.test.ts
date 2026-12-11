/** @jest-environment node */

import type { Meal, MealSummary } from "@/types/meal";
import { parseMealId, toMealCardDto, toMealDetailDto } from "./meal";

function makeBaseMeal(overrides: Partial<Meal> = {}): Meal {
  return {
    idMeal: "52772",
    strMeal: "Teriyaki Chicken Casserole",
    strCategory: "Chicken",
    strArea: "Japanese",
    strInstructions: "Preheat oven to 180C.\r\nBake for 30 minutes.",
    strMealThumb:
      "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
    strTags: "Meat,Casserole",
    strYoutube: "https://www.youtube.com/watch?v=4aZr5hZXP_s",
    strIngredient1: "soy sauce",
    strIngredient2: "water",
    strIngredient3: null,
    strIngredient4: null,
    strIngredient5: null,
    strIngredient6: null,
    strIngredient7: null,
    strIngredient8: null,
    strIngredient9: null,
    strIngredient10: null,
    strIngredient11: null,
    strIngredient12: null,
    strIngredient13: null,
    strIngredient14: null,
    strIngredient15: null,
    strIngredient16: null,
    strIngredient17: null,
    strIngredient18: null,
    strIngredient19: null,
    strIngredient20: null,
    strMeasure1: "3/4 cup",
    strMeasure2: "1/2 cup",
    strMeasure3: null,
    strMeasure4: null,
    strMeasure5: null,
    strMeasure6: null,
    strMeasure7: null,
    strMeasure8: null,
    strMeasure9: null,
    strMeasure10: null,
    strMeasure11: null,
    strMeasure12: null,
    strMeasure13: null,
    strMeasure14: null,
    strMeasure15: null,
    strMeasure16: null,
    strMeasure17: null,
    strMeasure18: null,
    strMeasure19: null,
    strMeasure20: null,
    ...overrides,
  };
}

describe("parseMealId", () => {
  it("accepts 1 to 20 digit strings", () => {
    expect(parseMealId("1")).toBe("1");
    expect(parseMealId("53099")).toBe("53099");
    expect(parseMealId("12345678901234567890")).toBe("12345678901234567890");
  });

  it("rejects non-numeric suffixes, empty strings, whitespace, arrays, >20 digits, negatives, and non-strings", () => {
    const invalidIds: unknown[] = [
      "5309988xxx",
      "",
      " 53099 ",
      ["53099"],
      "123456789012345678901",
      "-53099",
      null,
      undefined,
      53099,
    ];

    for (const id of invalidIds) {
      expect(parseMealId(id)).toBeNull();
    }
  });
});

describe("toMealCardDto", () => {
  it("maps a MealSummary with null category and area and zero undefined properties", () => {
    const summary: MealSummary = {
      idMeal: "52959",
      strMeal: " Baked Salmon ",
      strMealThumb:
        "https://www.themealdb.com/images/media/meals/1548772327.jpg",
    };

    const dto = toMealCardDto(summary);

    expect(dto).toEqual({
      id: "52959",
      name: "Baked Salmon",
      thumbnail:
        "https://www.themealdb.com/images/media/meals/1548772327.jpg",
      category: null,
      area: null,
    });
    expect(Object.values(dto).every((value) => value !== undefined)).toBe(true);
  });

  it("maps a full Meal including trimmed category and area", () => {
    const dto = toMealCardDto(
      makeBaseMeal({ strCategory: "  Chicken ", strArea: " Japanese " }),
    );

    expect(dto).toEqual({
      id: "52772",
      name: "Teriyaki Chicken Casserole",
      thumbnail:
        "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
      category: "Chicken",
      area: "Japanese",
    });
  });

  it("converts blank category and area strings to null", () => {
    const dto = toMealCardDto(
      makeBaseMeal({ strCategory: "   ", strArea: "" }),
    );

    expect(dto.category).toBeNull();
    expect(dto.area).toBeNull();
    expect(Object.values(dto).every((value) => value !== undefined)).toBe(true);
  });
});

describe("toMealDetailDto", () => {
  it("parses ingredients across slots 1 to 20, ignoring blanks and orphan measures", () => {
    const dto = toMealDetailDto(
      makeBaseMeal({
        strIngredient1: "  Flour  ",
        strMeasure1: "  200g  ",
        strIngredient2: "   ",
        strMeasure2: "1 tsp",
        strIngredient3: null,
        strMeasure3: "2 tbsp",
        strIngredient19: "Salt",
        strMeasure19: "   ",
        strIngredient20: "Pepper",
        strMeasure20: null,
      }),
    );

    expect(dto.ingredients).toEqual([
      { ingredient: "Flour", measure: "200g" },
      { ingredient: "Salt", measure: "" },
      { ingredient: "Pepper", measure: "" },
    ]);
  });

  it("parses tags, trimming entries and deduplicating case-insensitively", () => {
    expect(
      toMealDetailDto(
        makeBaseMeal({ strTags: " Pasta, , pasta, Quick ,QUICK,  Dinner , " }),
      ).tags,
    ).toEqual(["Pasta", "Quick", "Dinner"]);

    expect(toMealDetailDto(makeBaseMeal({ strTags: null })).tags).toEqual([]);
    expect(toMealDetailDto(makeBaseMeal({ strTags: "  ,  " })).tags).toEqual(
      [],
    );
  });

  it("parses single-paragraph and multi-step instructions whilst stripping redundant step prefixes and headers", () => {
    expect(
      toMealDetailDto(
        makeBaseMeal({ strInstructions: "Mix everything together and serve." }),
      ).instructions,
    ).toEqual(["Mix everything together and serve."]);

    const multiStep = [
      "STEP 1",
      "1. Preheat the oven to 180C.",
      "",
      "Step 2:",
      "2) Mix 200 g flour and butter.",
      "STEP 3: Chop the onions.",
      "4.",
      "   ",
      "3- Bake for 25 minutes.",
      "200 g cheese goes on top last.",
    ].join("\r\n");

    expect(
      toMealDetailDto(makeBaseMeal({ strInstructions: multiStep }))
        .instructions,
    ).toEqual([
      "Preheat the oven to 180C.",
      "Mix 200 g flour and butter.",
      "Chop the onions.",
      "Bake for 25 minutes.",
      "200 g cheese goes on top last.",
    ]);
  });

  it("enforces the YouTube HTTPS hostname allowlist and rejects unsafe URLs", () => {
    const validUrls = [
      "https://youtube.com/watch?v=123",
      "https://www.youtube.com/watch?v=123",
      "https://m.youtube.com/watch?v=123",
      "https://youtu.be/123",
    ];

    for (const url of validUrls) {
      expect(
        toMealDetailDto(makeBaseMeal({ strYoutube: url })).youtubeUrl,
      ).toBe(url);
    }

    const invalidUrls = [
      "http://www.youtube.com/watch?v=123",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "https://evil-youtube.com/watch?v=123",
      "https://youtube.com.evil.com/watch?v=123",
      "https://user:pass@www.youtube.com/watch?v=123",
      "not a url",
      "",
      "   ",
    ];

    for (const url of invalidUrls) {
      expect(
        toMealDetailDto(makeBaseMeal({ strYoutube: url })).youtubeUrl,
      ).toBeNull();
    }
  });

  it("enforces the thumbnail allowlist for TheMealDB HTTPS URLs and local fixture paths", () => {
    expect(
      toMealDetailDto(
        makeBaseMeal({
          strMealThumb: "https://www.themealdb.com/images/media/meals/abc.jpg",
        }),
      ).thumbnail,
    ).toBe("https://www.themealdb.com/images/media/meals/abc.jpg");

    expect(
      toMealDetailDto(
        makeBaseMeal({ strMealThumb: "/images/fixtures/meal-1.jpg" }),
      ).thumbnail,
    ).toBe("/images/fixtures/meal-1.jpg");

    const invalidThumbnails = [
      "/images/../secret.jpg",
      "/images//meal.jpg",
      "/images/meal?query=1",
      "//evil.com/images/a.jpg",
      "http://www.themealdb.com/images/a.jpg",
      "https://evil.com/images/a.jpg",
      "https://www.themealdb.com/other/a.jpg",
      "https://www.themealdb.com/images/%2e%2e/secret.jpg",
      "https://user:pass@www.themealdb.com/images/a.jpg",
      "",
    ];

    for (const thumb of invalidThumbnails) {
      expect(
        toMealDetailDto(makeBaseMeal({ strMealThumb: thumb })).thumbnail,
      ).toBeNull();
    }
  });

  it("emits zero undefined fields in MealDetailDto", () => {
    const dto = toMealDetailDto(
      makeBaseMeal({
        strCategory: "",
        strArea: "",
        strTags: null,
        strYoutube: "",
        strMealThumb: "",
      }),
    );

    expect(Object.values(dto).every((value) => value !== undefined)).toBe(true);
  });
});
