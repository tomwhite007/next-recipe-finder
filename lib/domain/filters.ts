import type { Meal, MealSummary } from "@/types/meal";

/**
 * Normalised filter criteria applied across category and area groups.
 */
export interface MealFilterCriteria {
  categories: readonly string[];
  areas: readonly string[];
}

/**
 * Parallel filter result groups from upstream category and area queries.
 */
export interface CombineMealListsOptions<T> {
  categoryLists: readonly (readonly T[])[];
  areaLists: readonly (readonly T[])[];
}

// Scoped idMeal deduplication preserving first-seen order for set union/intersection (ADR-004).
function unionMealLists<T extends Pick<MealSummary, "idMeal">>(
  lists: readonly (readonly T[])[],
): T[] {
  const seen = new Set<string>();
  const combined: T[] = [];

  for (const list of lists) {
    for (const meal of list) {
      if (seen.has(meal.idMeal)) {
        continue;
      }
      seen.add(meal.idMeal);
      combined.push(meal);
    }
  }

  return combined;
}

function intersectMealLists<T extends Pick<MealSummary, "idMeal">>(
  primary: readonly T[],
  secondary: readonly T[],
): T[] {
  const allowedIds = new Set(secondary.map((meal) => meal.idMeal));
  const seen = new Set<string>();
  const intersected: T[] = [];

  for (const meal of primary) {
    if (!allowedIds.has(meal.idMeal) || seen.has(meal.idMeal)) {
      continue;
    }
    seen.add(meal.idMeal);
    intersected.push(meal);
  }

  return intersected;
}

function normaliseFilterSet(values: readonly string[]): Set<string> {
  const set = new Set<string>();
  for (const value of values) {
    const trimmed = value.trim().toLowerCase();
    if (trimmed.length > 0) {
      set.add(trimmed);
    }
  }
  return set;
}

/**
 * Combines parallel category and area filter lists using OR within each group
 * and AND across groups. Empty-result requested groups (`[[]]`) intersect to `[]`.
 */
export function combineFilteredMealLists<
  T extends Pick<MealSummary, "idMeal">,
>(options: CombineMealListsOptions<T>): T[] {
  const hasCategories = options.categoryLists.length > 0;
  const hasAreas = options.areaLists.length > 0;

  if (!hasCategories && !hasAreas) {
    return [];
  }

  if (hasCategories && !hasAreas) {
    return unionMealLists(options.categoryLists);
  }

  if (!hasCategories && hasAreas) {
    return unionMealLists(options.areaLists);
  }

  return intersectMealLists(
    unionMealLists(options.categoryLists),
    unionMealLists(options.areaLists),
  );
}

/**
 * Filters full meal records in memory using OR within categories, OR within areas,
 * and AND across both filter groups (case-insensitive, trimmed matching).
 */
export function filterMeals<
  T extends Pick<Meal, "strCategory" | "strArea" | "strCountry">,
>(meals: readonly T[], criteria: MealFilterCriteria): T[] {
  const categorySet = normaliseFilterSet(criteria.categories);
  const areaSet = normaliseFilterSet(criteria.areas);

  return meals.filter((meal) => {
    const mealCategory = (meal.strCategory ?? "").trim().toLowerCase();
    const mealArea = (meal.strArea ?? "").trim().toLowerCase();
    const mealCountry = (meal.strCountry ?? "").trim().toLowerCase();

    const matchesCategory =
      categorySet.size === 0 ||
      (mealCategory.length > 0 && categorySet.has(mealCategory));
    // Match both strArea and strCountry to support partially migrated cuisines.
    const matchesArea =
      areaSet.size === 0 ||
      (mealArea.length > 0 && areaSet.has(mealArea)) ||
      (mealCountry.length > 0 && areaSet.has(mealCountry));

    return matchesCategory && matchesArea;
  });
}

/**
 * Returns a new array of meals sorted deterministically by name (UK English,
 * case-insensitive) with an `idMeal` tie-breaker.
 */
export function sortMealsByName<
  T extends Pick<MealSummary, "idMeal" | "strMeal">,
>(meals: readonly T[]): T[] {
  return [...meals].sort((a, b) => {
    // Trim names so upstream entries with leading spaces do not sort ahead of "A...".
    const nameOrder = a.strMeal
      .trim()
      .localeCompare(b.strMeal.trim(), "en-GB", {
        sensitivity: "base",
      });
    if (nameOrder !== 0) {
      return nameOrder;
    }
    return a.idMeal.localeCompare(b.idMeal, "en-GB");
  });
}
