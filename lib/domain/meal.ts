import { dedupeStringsCaseInsensitive } from "@/lib/domain/strings";
import type { Ingredient, Meal, MealSummary, SearchMeal } from "@/types/meal";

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

const INGREDIENT_KEY_PATTERN = /^strIngredient([1-9]\d*)$/;

const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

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

// Scan dynamic 1..N keys numerically rather than assuming fixed 1..20 bounds,
// normalising blank, null, and whitespace-only measure slots.
function parseIngredients(meal: Meal): Ingredient[] {
  const indices: number[] = [];

  for (const key of Object.keys(meal)) {
    const match = INGREDIENT_KEY_PATTERN.exec(key);
    if (match !== null) {
      indices.push(Number(match[1]));
    }
  }

  indices.sort((a, b) => a - b);

  const ingredients: Ingredient[] = [];

  for (const index of indices) {
    const rawIngredient = meal[`strIngredient${index}`];
    const ingredient =
      typeof rawIngredient === "string" ? rawIngredient.trim() : "";

    if (ingredient.length === 0) {
      continue;
    }

    const rawMeasure = meal[`strMeasure${index}`];
    const measure = typeof rawMeasure === "string" ? rawMeasure.trim() : "";

    ingredients.push({ ingredient, measure });
  }

  return ingredients;
}

function parseTags(rawTags: string | null | undefined): string[] {
  if (typeof rawTags !== "string") {
    return [];
  }

  return dedupeStringsCaseInsensitive(rawTags.split(","));
}

// Strip standalone step headings (including bare numbers without punctuation,
// as on meal 52996) and leading numbering so semantic <ol> rendering never
// produces duplicate step prefixes.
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

    if (/^(?:step\s*)?\d+\s*[.):-]?$/i.test(trimmed)) {
      continue;
    }

    const cleaned = trimmed
      .replace(/^(?:step\s*)?\d+\s*[.):-]\s+/i, "")
      .trim();

    steps.push(cleaned);
  }

  return steps;
}

// Enforce HTTPS and allowlisted YouTube hosts to block unsafe schemes.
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

// Enforce HTTPS, the www.themealdb.com/images/ prefix aligned with next.config.ts,
// and path-traversal checks on upstream thumbnail URLs.
function safeMealThumbUrl(rawUrl: string | null | undefined): string | null {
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
 * Extracts a validated 11-character YouTube video identifier from an
 * allowlisted HTTPS YouTube URL (`watch`, `youtu.be`, `embed`, `shorts`, or `live`).
 */
export function extractYoutubeVideoId(
  rawUrl: string | null | undefined,
): string | null {
  const safeUrl = safeYoutubeUrl(rawUrl);
  if (safeUrl === null) {
    return null;
  }

  const parsed = new URL(safeUrl);
  const segments = parsed.pathname.split("/").filter(Boolean);
  let candidate: string | null = null;

  if (parsed.hostname.toLowerCase() === "youtu.be") {
    if (segments.length === 1) {
      candidate = segments[0];
    }
  } else if (segments.length === 1 && segments[0] === "watch") {
    candidate = parsed.searchParams.get("v");
  } else if (
    segments.length === 2 &&
    (segments[0] === "embed" ||
      segments[0] === "shorts" ||
      segments[0] === "live")
  ) {
    candidate = segments[1];
  }

  return candidate !== null && YOUTUBE_VIDEO_ID_PATTERN.test(candidate)
    ? candidate
    : null;
}

/**
 * Derives a privacy-enhanced `https://www.youtube-nocookie.com/embed/...` URL
 * only when the allowlisted YouTube URL resolves to a strict 11-character video ID.
 */
export function getYoutubeEmbedUrl(
  rawUrl: string | null | undefined,
): string | null {
  const videoId = extractYoutubeVideoId(rawUrl);
  return videoId !== null
    ? `https://www.youtube-nocookie.com/embed/${videoId}`
    : null;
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
 * Maps a `Meal`, `SearchMeal`, or `MealSummary` record to a minimal serialisable card DTO.
 */
export function toMealCardDto(
  meal: Meal | MealSummary | SearchMeal,
): MealCardDto {
  // Fall back to strCountry on migrated upstream records where strArea is null.
  const area =
    ("strArea" in meal ? nullableTrimmed(meal.strArea) : null) ??
    ("strCountry" in meal ? nullableTrimmed(meal.strCountry) : null);

  return {
    id: meal.idMeal,
    name: meal.strMeal.trim(),
    thumbnail: safeMealThumbUrl(meal.strMealThumb),
    category: "strCategory" in meal ? nullableTrimmed(meal.strCategory) : null,
    area,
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
    // Fall back to strCountry on migrated upstream records where strArea is null.
    area: nullableTrimmed(meal.strArea) ?? nullableTrimmed(meal.strCountry),
    thumbnail: safeMealThumbUrl(meal.strMealThumb),
    instructions: parseInstructions(meal.strInstructions),
    ingredients: parseIngredients(meal),
    tags: parseTags(meal.strTags),
    youtubeUrl: safeYoutubeUrl(meal.strYoutube),
  };
}
