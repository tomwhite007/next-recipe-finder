import { z } from "zod";
import { type MealDetailDto, toMealDetailDto } from "@/lib/domain/meal";
import { dedupeStringsCaseInsensitive } from "@/lib/domain/strings";
import type { Meal, MealSummary, SearchMeal } from "@/types/meal";
import { MealDbRequestError } from "./client";

export interface AreaMetadata {
  areas: string[];
  countriesByArea: Record<string, string[]>;
}

export type MealLookupCacheEntry =
  | { status: "found"; meal: MealDetailDto }
  | { status: "not_found" }
  | { status: "invalid_id" };

const INGREDIENT_FIELD_PATTERN = /^strIngredient([1-9]\d*)$/;
const MEASURE_FIELD_PATTERN = /^strMeasure([1-9]\d*)$/;

const nullableStringToNull = z
  .string()
  .nullish()
  .transform((value) => value ?? null);

const mealSchema = z
  .looseObject({
    idMeal: z.string().trim().min(1),
    strMeal: z.string(),
    strCategory: nullableStringToNull,
    strArea: nullableStringToNull,
    strCountry: nullableStringToNull,
    strInstructions: nullableStringToNull,
    strMealThumb: nullableStringToNull,
    strTags: nullableStringToNull,
    strYoutube: nullableStringToNull,
  })
  .transform((raw, ctx): Meal => {
    const meal: Meal = {
      idMeal: raw.idMeal,
      strMeal: raw.strMeal,
      strCategory: raw.strCategory,
      strArea: raw.strArea,
      strCountry: raw.strCountry,
      strInstructions: raw.strInstructions,
      strMealThumb: raw.strMealThumb,
      strTags: raw.strTags,
      strYoutube: raw.strYoutube,
    };

    let hasInvalidDynamicField = false;

    for (const [key, value] of Object.entries(raw)) {
      const ingredientMatch = INGREDIENT_FIELD_PATTERN.exec(key);
      const measureMatch = MEASURE_FIELD_PATTERN.exec(key);
      const fieldMatch = ingredientMatch ?? measureMatch;
      if (fieldMatch === null) {
        continue;
      }

      if (
        value !== null &&
        value !== undefined &&
        typeof value !== "string"
      ) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${key} must be a string, null, or undefined.`,
        });
        hasInvalidDynamicField = true;
        continue;
      }

      const fieldPrefix =
        ingredientMatch !== null ? "strIngredient" : "strMeasure";
      meal[`${fieldPrefix}${Number(fieldMatch[1])}`] = value ?? null;
    }

    if (hasInvalidDynamicField) {
      return z.NEVER;
    }

    return meal;
  });

const searchMealSchema = z.object({
  idMeal: z.string().trim().min(1),
  strMeal: z.string(),
  strCategory: nullableStringToNull,
  strArea: nullableStringToNull,
  strCountry: nullableStringToNull,
  strMealThumb: nullableStringToNull,
});

const mealSummarySchema = z.object({
  idMeal: z.string().trim().min(1),
  strMeal: z.string(),
  strMealThumb: nullableStringToNull,
  strArea: nullableStringToNull,
  strCountry: nullableStringToNull,
});

const categoryItemSchema = z.object({
  strCategory: z.string().nullish(),
});

const areaItemSchema = z.object({
  strArea: z.string().nullish(),
  strCountry: z.string().nullish(),
});

function extractMealsField(payload: unknown): unknown {
  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload) ||
    !Object.prototype.hasOwnProperty.call(payload, "meals")
  ) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB response payload is missing a meals property.",
    });
  }

  return (payload as { meals: unknown }).meals;
}

function parseMealsArray<T>(
  payload: unknown,
  itemSchema: z.ZodType<T>,
  label: string,
): T[] {
  const meals = extractMealsField(payload);
  if (meals === null) {
    return [];
  }
  if (!Array.isArray(meals)) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: `TheMealDB ${label} payload is not an array.`,
    });
  }

  const parsed = z.array(itemSchema).safeParse(meals);
  if (!parsed.success) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: `TheMealDB ${label} contains invalid items.`,
    });
  }

  return parsed.data;
}

export function parseCategoryListPayload(payload: unknown): string[] {
  const items = parseMealsArray(payload, categoryItemSchema, "strCategory list");
  return dedupeStringsCaseInsensitive(
    items.map((item) => item.strCategory),
  ).sort((a, b) => a.localeCompare(b, "en-GB", { sensitivity: "base" }));
}

export function parseAreaMetadataPayload(payload: unknown): AreaMetadata {
  const items = parseMealsArray(payload, areaItemSchema, "strArea list");
  const seenAreas = new Set<string>();
  const seenCountriesByArea = new Map<string, Set<string>>();
  const areas: string[] = [];
  const countriesByArea: Record<string, string[]> = {};

  for (const item of items) {
    if (typeof item.strArea !== "string") {
      continue;
    }

    const trimmedArea = item.strArea.trim();
    if (trimmedArea.length === 0) {
      continue;
    }

    const areaKey = trimmedArea.toLowerCase();
    if (!seenAreas.has(areaKey)) {
      seenAreas.add(areaKey);
      areas.push(trimmedArea);
    }

    if (typeof item.strCountry !== "string") {
      continue;
    }

    const trimmedCountry = item.strCountry.trim();
    if (trimmedCountry.length === 0) {
      continue;
    }

    let seenCountries = seenCountriesByArea.get(areaKey);
    if (!seenCountries) {
      seenCountries = new Set<string>();
      seenCountriesByArea.set(areaKey, seenCountries);
    }

    const countryKey = trimmedCountry.toLowerCase();
    if (seenCountries.has(countryKey)) {
      continue;
    }

    seenCountries.add(countryKey);
    const list = countriesByArea[areaKey] ?? [];
    list.push(trimmedCountry);
    countriesByArea[areaKey] = list;
  }

  areas.sort((a, b) => a.localeCompare(b, "en-GB", { sensitivity: "base" }));

  return { areas, countriesByArea };
}

export function parseMealSummaryListPayload(payload: unknown): MealSummary[] {
  return parseMealsArray(payload, mealSummarySchema, "filter response");
}

export function parseSearchMealListPayload(payload: unknown): SearchMeal[] {
  return parseMealsArray(payload, searchMealSchema, "search response");
}

export function parseMealLookupPayload(payload: unknown): MealLookupCacheEntry {
  const meals = extractMealsField(payload);
  if (typeof meals === "string") {
    return { status: "invalid_id" };
  }
  if (meals === null) {
    return { status: "not_found" };
  }
  if (!Array.isArray(meals)) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB lookup response is not an array.",
    });
  }
  if (meals.length === 0) {
    return { status: "not_found" };
  }

  const parsed = mealSchema.safeParse(meals[0]);
  if (!parsed.success) {
    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB lookup response contains an invalid meal record.",
    });
  }

  return {
    status: "found",
    meal: toMealDetailDto(parsed.data),
  };
}
