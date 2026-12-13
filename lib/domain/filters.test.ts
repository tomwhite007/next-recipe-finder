/** @jest-environment node */

import type { Meal, MealSummary } from "@/types/meal";
import {
  combineFilteredMealLists,
  filterMeals,
  sortMealsByName,
} from "./filters";

function makeSummary(idMeal: string, strMeal: string): MealSummary {
  return {
    idMeal,
    strMeal,
    strMealThumb: `https://www.themealdb.com/images/media/meals/${idMeal}.jpg`,
  };
}

function makeMeal(
  idMeal: string,
  strMeal: string,
  strCategory: string | null,
  strArea: string | null,
): Meal {
  return {
    idMeal,
    strMeal,
    strCategory,
    strArea,
    strInstructions: "Cook thoroughly.",
    strMealThumb: `https://www.themealdb.com/images/media/meals/${idMeal}.jpg`,
    strTags: null,
    strYoutube: "",
  };
}

describe("combineFilteredMealLists", () => {
  const m1 = makeSummary("1", "Beef Lasagne");
  const m2 = makeSummary("2", "Chicken Parmigiana");
  const m3 = makeSummary("3", "Beef Bourguignon");
  const m4 = makeSummary("4", "Risotto");

  it("returns an empty array when both categoryLists and areaLists are empty", () => {
    expect(
      combineFilteredMealLists({ categoryLists: [], areaLists: [] }),
    ).toEqual([]);
  });

  it("unions category lists with OR semantics and preserves first-seen order without duplicates", () => {
    const duplicateM1 = makeSummary("1", "Beef Lasagne Duplicate");
    const result = combineFilteredMealLists({
      categoryLists: [
        [m1, m3],
        [m2, duplicateM1],
      ],
      areaLists: [],
    });

    expect(result).toEqual([m1, m3, m2]);
  });

  it("unions area lists when only areaLists are provided", () => {
    const result = combineFilteredMealLists({
      categoryLists: [],
      areaLists: [
        [m1, m2],
        [m2, m4],
      ],
    });

    expect(result).toEqual([m1, m2, m4]);
  });

  it("intersects category union and area union for (Beef OR Chicken) AND Italian", () => {
    const beefMeals = [m1, m3];
    const chickenMeals = [m2];
    const italianMeals = [m4, m2, m1];

    const result = combineFilteredMealLists({
      categoryLists: [beefMeals, chickenMeals],
      areaLists: [italianMeals],
    });

    expect(result).toEqual([m1, m2]);
  });

  it("returns an empty array when a requested filter group returned no meals instead of widening results", () => {
    expect(
      combineFilteredMealLists({
        categoryLists: [[]],
        areaLists: [[m1]],
      }),
    ).toEqual([]);

    expect(
      combineFilteredMealLists({
        categoryLists: [[m1]],
        areaLists: [[]],
      }),
    ).toEqual([]);
  });
});

describe("filterMeals", () => {
  const meals = [
    makeMeal("1", "Beef Lasagne", "Beef", "Italian"),
    makeMeal("2", "Chicken Parmigiana", "Chicken", "Italian"),
    makeMeal("3", "Beef Bourguignon", "Beef", "French"),
    makeMeal("4", "Pad Thai", "Seafood", "Thai"),
  ];

  it("returns all meals as a shallow copy when criteria are empty or whitespace-only", () => {
    const filtered = filterMeals(meals, { categories: [], areas: [] });

    expect(filtered).toEqual(meals);
    expect(filtered).not.toBe(meals);

    expect(
      filterMeals(meals, { categories: ["   "], areas: ["\t"] }),
    ).toEqual(meals);
  });

  it("applies OR within categories and OR within areas independently", () => {
    expect(
      filterMeals(meals, {
        categories: ["beef", "  SEAFOOD  "],
        areas: [],
      }).map((meal) => meal.idMeal),
    ).toEqual(["1", "3", "4"]);

    expect(
      filterMeals(meals, {
        categories: [],
        areas: [" french ", "THAI"],
      }).map((meal) => meal.idMeal),
    ).toEqual(["3", "4"]);
  });

  it("applies AND across categories and areas with case-insensitive trimmed matching", () => {
    const paddedMeal = makeMeal("5", "Padded Pie", "  Beef ", " British ");
    const result = filterMeals([...meals, paddedMeal], {
      categories: ["  beef", "chicken "],
      areas: ["ITALIAN", "british"],
    });

    expect(result.map((meal) => meal.idMeal)).toEqual(["1", "2", "5"]);
  });

  it("handles nullable strCategory and strArea safely without throwing", () => {
    const nullMetadataMeal = makeMeal("6", "Belgian Waterzooi", null, null);
    const pool = [...meals, nullMetadataMeal];

    expect(filterMeals(pool, { categories: [], areas: [] })).toHaveLength(5);
    expect(
      filterMeals(pool, { categories: ["Beef"], areas: [] }).map(
        (meal) => meal.idMeal,
      ),
    ).toEqual(["1", "3"]);
    expect(
      filterMeals(pool, { categories: [], areas: ["Italian"] }).map(
        (meal) => meal.idMeal,
      ),
    ).toEqual(["1", "2"]);
  });

  it("matches meals by strCountry when strArea is null or differs from the demonym", () => {
    const belgianMeal: Meal = {
      ...makeMeal("6", "Belgian Waterzooi", "Chicken", null),
      strCountry: "Belgium",
    };
    const indianMeal: Meal = {
      ...makeMeal("7", "Chicken Handi", "Chicken", "India"),
      strCountry: "India",
    };

    const result = filterMeals([...meals, belgianMeal, indianMeal], {
      categories: ["Chicken"],
      areas: ["Belgian", "Belgium", "Indian", "India"],
    });

    expect(result.map((meal) => meal.idMeal)).toEqual(["6", "7"]);
  });
});

describe("sortMealsByName", () => {
  it("sorts meals deterministically by name case-insensitively with an idMeal tie-breaker without mutating input", () => {
    const input = [
      makeSummary("30", "Zucchini Bake"),
      makeSummary("20", "apple pie"),
      makeSummary("10", "Apple Pie"),
      makeSummary("15", "Beef Stew"),
    ];
    const snapshot = [...input];

    const sorted = sortMealsByName(input);

    expect(sorted.map((meal) => meal.idMeal)).toEqual(["10", "20", "15", "30"]);
    expect(input).toEqual(snapshot);
  });

  it("trims leading whitespace in strMeal when sorting", () => {
    const input = [
      makeSummary("52885", " Bubble & Squeak"),
      makeSummary("52768", "Apple & Blackberry Crumble"),
      makeSummary("52800", "Baked Salmon"),
    ];

    const sorted = sortMealsByName(input);

    expect(sorted.map((meal) => meal.idMeal)).toEqual([
      "52768",
      "52800",
      "52885",
    ]);
  });
});
