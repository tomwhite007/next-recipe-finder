import type { Ingredient, Meal, MealSummary } from "@/types/meal";

/**
 * Minimal meal summary DTO serialised into list views via `getServerSideProps`.
 */
export interface MealCardDto {
  id: string;
  name: string;
  thumbnail: string | null;
  category: string | null;
  area: string | null;
}

/**
 * Normalised meal detail DTO serialised into `/meals/[id]` via `getServerSideProps`.
 */
export interface MealDetailDto {
  id: string;
  name: string;
  category: string | null;
  area: string | null;
  thumbnail: string | null;
  instructions: string[];
  ingredients: Ingredient[];
  tags: string[];
  youtubeUrl: string | null;
}

type IngredientKey =
  | "strIngredient1"
  | "strIngredient2"
  | "strIngredient3"
  | "strIngredient4"
  | "strIngredient5"
  | "strIngredient6"
  | "strIngredient7"
  | "strIngredient8"
  | "strIngredient9"
  | "strIngredient10"
  | "strIngredient11"
  | "strIngredient12"
  | "strIngredient13"
  | "strIngredient14"
  | "strIngredient15"
  | "strIngredient16"
  | "strIngredient17"
  | "strIngredient18"
  | "strIngredient19"
  | "strIngredient20";

type MeasureKey =
  | "strMeasure1"
  | "strMeasure2"
  | "strMeasure3"
  | "strMeasure4"
  | "strMeasure5"
  | "strMeasure6"
  | "strMeasure7"
  | "strMeasure8"
  | "strMeasure9"
  | "strMeasure10"
  | "strMeasure11"
  | "strMeasure12"
  | "strMeasure13"
  | "strMeasure14"
  | "strMeasure15"
  | "strMeasure16"
  | "strMeasure17"
  | "strMeasure18"
  | "strMeasure19"
  | "strMeasure20";

const INGREDIENT_MEASURE_KEYS: readonly (readonly [
  IngredientKey,
  MeasureKey,
])[] = [
  ["strIngredient1", "strMeasure1"],
  ["strIngredient2", "strMeasure2"],
  ["strIngredient3", "strMeasure3"],
  ["strIngredient4", "strMeasure4"],
  ["strIngredient5", "strMeasure5"],
  ["strIngredient6", "strMeasure6"],
  ["strIngredient7", "strMeasure7"],
  ["strIngredient8", "strMeasure8"],
  ["strIngredient9", "strMeasure9"],
  ["strIngredient10", "strMeasure10"],
  ["strIngredient11", "strMeasure11"],
  ["strIngredient12", "strMeasure12"],
  ["strIngredient13", "strMeasure13"],
  ["strIngredient14", "strMeasure14"],
  ["strIngredient15", "strMeasure15"],
  ["strIngredient16", "strMeasure16"],
  ["strIngredient17", "strMeasure17"],
  ["strIngredient18", "strMeasure18"],
  ["strIngredient19", "strMeasure19"],
  ["strIngredient20", "strMeasure20"],
];

const ALLOWED_YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
]);

function nullableTrimmed(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseIngredients(meal: Meal): Ingredient[] {
  const ingredients: Ingredient[] = [];

  for (const [ingredientKey, measureKey] of INGREDIENT_MEASURE_KEYS) {
    const rawIngredient = meal[ingredientKey];
    const ingredient =
      typeof rawIngredient === "string" ? rawIngredient.trim() : "";

    if (ingredient.length === 0) {
      continue;
    }

    const rawMeasure = meal[measureKey];
    const measure = typeof rawMeasure === "string" ? rawMeasure.trim() : "";

    ingredients.push({ ingredient, measure });
  }

  return ingredients;
}

function parseTags(rawTags: string | null | undefined): string[] {
  if (typeof rawTags !== "string") {
    return [];
  }

  const tags: string[] = [];
  const seen = new Set<string>();

  for (const part of rawTags.split(",")) {
    const trimmed = part.trim();
    if (trimmed.length === 0) {
      continue;
    }

    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    tags.push(trimmed);
  }

  return tags;
}

function parseInstructions(
  rawInstructions: string | null | undefined,
): string[] {
  if (typeof rawInstructions !== "string") {
    return [];
  }

  const steps: string[] = [];

  for (const rawLine of rawInstructions.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (trimmed.length === 0) {
      continue;
    }

    if (/^(?:step\s*\d+\s*[:.-]?|\d+\s*[.):-])$/i.test(trimmed)) {
      continue;
    }

    const cleaned = trimmed
      .replace(/^(?:step\s*)?\d+\s*[.):-]\s+/i, "")
      .trim();
    if (cleaned.length === 0) {
      continue;
    }

    steps.push(cleaned);
  }

  return steps;
}

function safeYoutubeUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = nullableTrimmed(rawUrl);
  if (trimmed === null) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") {
    return null;
  }

  if (parsed.username !== "" || parsed.password !== "") {
    return null;
  }

  if (!ALLOWED_YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase())) {
    return null;
  }

  return parsed.toString();
}

function safeMealThumbUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = nullableTrimmed(rawUrl);
  if (trimmed === null) {
    return null;
  }

  if (trimmed.startsWith("/images/")) {
    if (
      /^\/images\/[a-zA-Z0-9._/-]+$/.test(trimmed) &&
      !trimmed.includes("..") &&
      !trimmed.includes("//")
    ) {
      return trimmed;
    }
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") {
    return null;
  }

  if (parsed.username !== "" || parsed.password !== "") {
    return null;
  }

  if (parsed.hostname.toLowerCase() !== "www.themealdb.com") {
    return null;
  }

  if (!parsed.pathname.startsWith("/images/")) {
    return null;
  }

  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }

  if (
    trimmed.includes("..") ||
    parsed.pathname.includes("..") ||
    decodedPathname.includes("..") ||
    decodedPathname.includes("\\")
  ) {
    return null;
  }

  return parsed.toString();
}

/**
 * Validates a route or service meal identifier as 1 to 20 ASCII digits.
 */
export function parseMealId(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  return /^\d{1,20}$/.test(raw) ? raw : null;
}

/**
 * Maps a full `Meal` or `MealSummary` record to a minimal serialisable card DTO.
 */
export function toMealCardDto(meal: Meal | MealSummary): MealCardDto {
  return {
    id: meal.idMeal,
    name: meal.strMeal.trim(),
    thumbnail: safeMealThumbUrl(meal.strMealThumb),
    category: "strCategory" in meal ? nullableTrimmed(meal.strCategory) : null,
    area: "strArea" in meal ? nullableTrimmed(meal.strArea) : null,
  };
}

/**
 * Maps a full `Meal` record to a sanitised, serialisable detail DTO.
 */
export function toMealDetailDto(meal: Meal): MealDetailDto {
  return {
    id: meal.idMeal,
    name: meal.strMeal.trim(),
    category: nullableTrimmed(meal.strCategory),
    area: nullableTrimmed(meal.strArea),
    thumbnail: safeMealThumbUrl(meal.strMealThumb),
    instructions: parseInstructions(meal.strInstructions),
    ingredients: parseIngredients(meal),
    tags: parseTags(meal.strTags),
    youtubeUrl: safeYoutubeUrl(meal.strYoutube),
  };
}
