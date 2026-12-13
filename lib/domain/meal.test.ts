/** @jest-environment node */

import type { Meal, MealSummary } from "@/types/meal";
import {
  extractYoutubeVideoId,
  getYoutubeEmbedUrl,
  parseMealId,
  toMealCardDto,
  toMealDetailDto,
} from "./meal";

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
    strMeasure1: "3/4 cup",
    strMeasure2: "1/2 cup",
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
      toMealDetailDto(makeBaseMeal({ strInstructions: null })).instructions,
    ).toEqual([]);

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

  it("strips bare standalone step numbers without trailing punctuation while preserving ingredient quantities", () => {
    const bareNumberSteps = [
      "1",
      "Preheat oven to 425 degrees.",
      "2",
      "Toss carrots on a baking sheet.",
      "3",
      "200 g cheese goes on top last.",
    ].join("\r\n");

    expect(
      toMealDetailDto(makeBaseMeal({ strInstructions: bareNumberSteps }))
        .instructions,
    ).toEqual([
      "Preheat oven to 425 degrees.",
      "Toss carrots on a baking sheet.",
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

  it("enforces the thumbnail allowlist for TheMealDB HTTPS URLs", () => {
    expect(
      toMealDetailDto(
        makeBaseMeal({
          strMealThumb: "https://www.themealdb.com/images/media/meals/abc.jpg",
        }),
      ).thumbnail,
    ).toBe("https://www.themealdb.com/images/media/meals/abc.jpg");

    const invalidThumbnails = [
      "/images/fixtures/meal-1.jpg",
      "/images/../secret.jpg",
      "/images//meal.jpg",
      "/images/meal?query=1",
      "//evil.com/images/a.jpg",
      "http://www.themealdb.com/images/a.jpg",
      "https://evil.com/images/a.jpg",
      "https://www.themealdb.com/other/a.jpg",
      "https://www.themealdb.com/images/%2e%2e/secret.jpg",
      "https://www.themealdb.com/images/%E0%A4%A.jpg",
      "https://www.themealdb.com/images/media/%5csecret.jpg",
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

  it("normalises recorded live-like payloads with null area, empty YouTube, whitespace measures, and mixed empty slots", () => {
    const waterzooiLike: Meal = {
      idMeal: "53466",
      strMeal: "Belgian Waterzooi Chicken",
      strCategory: "Chicken",
      strArea: null,
      strInstructions: "Simmer chicken.\r\n\r\nServe hot.",
      strMealThumb:
        "https://www.themealdb.com/images/media/meals/nmxec11782498644.jpg",
      strTags: null,
      strYoutube: "",
      strIngredient1: "Chicken Legs",
      strIngredient7: "Potatoes",
      strIngredient10: "Cream",
      strIngredient15: "Salt",
      strIngredient16: "",
      strIngredient17: "   ",
      strIngredient18: null,
      strMeasure1: "1",
      strMeasure7: "100g ",
      strMeasure10: "1 1/2 cups ",
      strMeasure15: "Pinch",
      strMeasure16: "",
      strMeasure17: " ",
      strMeasure18: null,
    };

    const dto = toMealDetailDto(waterzooiLike);

    expect(dto).toEqual({
      id: "53466",
      name: "Belgian Waterzooi Chicken",
      category: "Chicken",
      area: null,
      thumbnail:
        "https://www.themealdb.com/images/media/meals/nmxec11782498644.jpg",
      instructions: ["Simmer chicken.", "Serve hot."],
      ingredients: [
        { ingredient: "Chicken Legs", measure: "1" },
        { ingredient: "Potatoes", measure: "100g" },
        { ingredient: "Cream", measure: "1 1/2 cups" },
        { ingredient: "Salt", measure: "Pinch" },
      ],
      tags: [],
      youtubeUrl: null,
    });
  });

  it("sorts ingredient keys numerically past index 9 rather than lexicographically", () => {
    const scrambledMeal: Meal = {
      idMeal: "52772",
      strMeal: "Numeric Order Meal",
      strCategory: "Chicken",
      strArea: "Japanese",
      strInstructions: "Cook.",
      strMealThumb:
        "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
      strTags: null,
      strYoutube: null,
      strIngredient1: "First",
      strIngredient10: "Tenth",
      strIngredient2: "Second",
      strIngredient11: "Eleventh",
      strIngredient9: "Ninth",
      strMeasure1: "1g",
      strMeasure10: "10g",
      strMeasure2: "2g",
      strMeasure11: "11g",
      strMeasure9: "9g",
    };

    expect(toMealDetailDto(scrambledMeal).ingredients).toEqual([
      { ingredient: "First", measure: "1g" },
      { ingredient: "Second", measure: "2g" },
      { ingredient: "Ninth", measure: "9g" },
      { ingredient: "Tenth", measure: "10g" },
      { ingredient: "Eleventh", measure: "11g" },
    ]);
  });

  it("parses dynamic ingredient slots beyond index 20 in numeric order", () => {
    const dto = toMealDetailDto(
      makeBaseMeal({
        strIngredient21: "Sesame Oil",
        strMeasure21: "1 tsp",
        strIngredient22: "Spring Onion",
        strMeasure22: "2 chopped",
      }),
    );

    expect(dto.ingredients).toEqual([
      { ingredient: "soy sauce", measure: "3/4 cup" },
      { ingredient: "water", measure: "1/2 cup" },
      { ingredient: "Sesame Oil", measure: "1 tsp" },
      { ingredient: "Spring Onion", measure: "2 chopped" },
    ]);
  });

  it("falls back to strCountry when strArea is null or blank while preferring strArea when present", () => {
    const fallbackMeal = makeBaseMeal({
      strArea: null,
      strCountry: "  Belgium ",
    });
    const preferAreaMeal = makeBaseMeal({
      strArea: "Japanese",
      strCountry: "Japan",
    });
    const neitherMeal = makeBaseMeal({
      strArea: " ",
      strCountry: null,
    });
    const summaryWithCountry: MealSummary = {
      idMeal: "53466",
      strMeal: "Belgian Waterzooi Chicken",
      strMealThumb:
        "https://www.themealdb.com/images/media/meals/nmxec11782498644.jpg",
      strArea: null,
      strCountry: "Belgium",
    };

    expect(toMealCardDto(fallbackMeal).area).toBe("Belgium");
    expect(toMealDetailDto(fallbackMeal).area).toBe("Belgium");
    expect(toMealCardDto(summaryWithCountry).area).toBe("Belgium");

    expect(toMealCardDto(preferAreaMeal).area).toBe("Japanese");
    expect(toMealDetailDto(preferAreaMeal).area).toBe("Japanese");

    expect(toMealCardDto(neitherMeal).area).toBeNull();
    expect(toMealDetailDto(neitherMeal).area).toBeNull();
  });
});

describe("extractYoutubeVideoId and getYoutubeEmbedUrl", () => {
  it("extracts 11-character video IDs and builds privacy-enhanced embed URLs across supported YouTube URL formats", () => {
    const validCases: ReadonlyArray<[string, string]> = [
      ["https://youtube.com/watch?v=4aZr5hZXP_s", "4aZr5hZXP_s"],
      [
        "https://www.youtube.com/watch?v=4aZr5hZXP_s&t=42s&feature=youtu.be",
        "4aZr5hZXP_s",
      ],
      ["https://m.youtube.com/watch?v=1IszT_guI08", "1IszT_guI08"],
      ["https://youtu.be/4aZr5hZXP_s", "4aZr5hZXP_s"],
      ["https://youtu.be/4aZr5hZXP_s/?si=abc123", "4aZr5hZXP_s"],
      ["https://www.youtube.com/embed/4aZr5hZXP_s", "4aZr5hZXP_s"],
      ["https://www.youtube.com/shorts/4aZr5hZXP_s", "4aZr5hZXP_s"],
      ["https://www.youtube.com/live/4aZr5hZXP_s?feature=share", "4aZr5hZXP_s"],
    ];

    for (const [url, expectedId] of validCases) {
      expect(extractYoutubeVideoId(url)).toBe(expectedId);
      expect(getYoutubeEmbedUrl(url)).toBe(
        `https://www.youtube-nocookie.com/embed/${expectedId}`,
      );
    }
  });

  it("returns null for non-11-character IDs, invalid characters, non-video paths, and unsafe or missing URLs", () => {
    const invalidCases: ReadonlyArray<string | null | undefined> = [
      "https://www.youtube.com/watch?v=123",
      "https://www.youtube.com/watch?v=4aZr5hZXP_sExtra",
      "https://www.youtube.com/watch?v=4aZr5hZXP$s",
      "https://www.youtube.com/watch",
      "https://youtu.be/4aZr5hZXP_s/extra",
      "https://youtu.be/",
      "https://www.youtube.com/playlist?list=PL1234567890",
      "https://www.youtube.com/@Allrecipes",
      "https://www.youtube.com/channel/UC1234567890",
      "http://www.youtube.com/watch?v=4aZr5hZXP_s",
      "javascript:alert(1)",
      "https://evil-youtube.com/watch?v=4aZr5hZXP_s",
      "https://user:pass@www.youtube.com/watch?v=4aZr5hZXP_s",
      "",
      "   ",
      null,
      undefined,
    ];

    for (const url of invalidCases) {
      expect(extractYoutubeVideoId(url)).toBeNull();
      expect(getYoutubeEmbedUrl(url)).toBeNull();
    }
  });
});
