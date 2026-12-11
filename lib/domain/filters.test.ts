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
  strCategory: string,
  strArea: string,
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
    strIngredient1: null,
    strIngredient2: null,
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
    strMeasure1: null,
    strMeasure2: null,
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

  it("returns all meals as a shallow copy when criteria are empty", () => {
    const filtered = filterMeals(meals, { categories: [], areas: [] });

    expect(filtered).toEqual(meals);
    expect(filtered).not.toBe(meals);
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
});
