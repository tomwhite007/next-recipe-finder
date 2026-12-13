import type { MealDetailDto } from "@/lib/domain/meal";

export const SITE_NAME = "Recipe Finder";

export const DEFAULT_META_DESCRIPTION =
  "Search and discover delicious meals from around the world. Browse recipes by category, cuisine, and ingredients.";

/**
 * Normalised document title and meta description values for a rendered route.
 */
export interface PageMetadata {
  title: string;
  description: string;
}

/**
 * Input parameters used to derive homepage `<title>` and `<meta name="description">`.
 */
export interface HomeMetadataInput {
  searchQuery: string;
  selectedCategories: readonly string[];
  selectedAreas: readonly string[];
  hasActiveQuery: boolean;
  currentPage: number;
}

/**
 * Formats a static route title with the shared site suffix.
 */
export function buildStaticPageTitle(pageTitle: string): string {
  return `${pageTitle} - ${SITE_NAME}`;
}

/**
 * Derives dynamic page title and meta description for the homepage from the
 * active search term, canonicalised filter selections, and pagination state.
 */
export function buildHomeMetadata(input: HomeMetadataInput): PageMetadata {
  const trimmedSearch = input.searchQuery.trim();
  const pageSuffix =
    input.currentPage > 1 ? ` (Page ${input.currentPage})` : "";
  const activeFilters = [
    ...input.selectedCategories,
    ...input.selectedAreas,
  ];

  let title: string;
  if (trimmedSearch.length > 0) {
    title = `${trimmedSearch} Recipes${pageSuffix} - ${SITE_NAME}`;
  } else if (activeFilters.length > 0) {
    title = `${activeFilters.join(", ")} Recipes${pageSuffix} - ${SITE_NAME}`;
  } else if (input.hasActiveQuery) {
    // Avoid reflecting allowlist-rejected raw query params in the document title.
    title = `Filtered Recipes${pageSuffix} - ${SITE_NAME}`;
  } else {
    title = SITE_NAME;
  }

  const description =
    trimmedSearch.length > 0
      ? `Search and discover delicious ${trimmedSearch} recipes from around the world. Browse recipes by category, cuisine, and ingredients.`
      : DEFAULT_META_DESCRIPTION;

  return { title, description };
}

/**
 * Derives dynamic page title and meta description for a recipe detail route.
 */
export function buildMealDetailMetadata(
  meal: Pick<MealDetailDto, "name" | "category" | "area" | "youtubeUrl">,
): PageMetadata {
  const title = `${meal.name} - ${SITE_NAME}`;
  const parts = [`Learn how to make ${meal.name}.`];

  if (meal.category !== null && meal.area !== null) {
    parts.push(`${meal.category} recipe from ${meal.area} cuisine.`);
  } else if (meal.category !== null) {
    parts.push(`${meal.category} recipe.`);
  } else if (meal.area !== null) {
    parts.push(`Recipe from ${meal.area} cuisine.`);
  }

  if (meal.youtubeUrl !== null) {
    parts.push("View ingredients, instructions, and video tutorial.");
  } else {
    parts.push("View ingredients and instructions.");
  }

  return {
    title,
    description: parts.join(" "),
  };
}
