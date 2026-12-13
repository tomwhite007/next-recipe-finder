/**
 * Type definitions for TheMealDB API
 * API Documentation: https://www.themealdb.com/api.php
 */

export interface Meal {
  idMeal: string;
  strMeal: string;
  strCategory: string | null;
  strArea: string | null;
  strCountry?: string | null;
  strInstructions: string | null;
  strMealThumb: string | null;
  strTags: string | null;
  strYoutube: string | null;
  [key: `strIngredient${number}`]: string | null | undefined;
  [key: `strMeasure${number}`]: string | null | undefined;
}

export interface MealSummary {
  idMeal: string;
  strMeal: string;
  strMealThumb: string | null;
  strArea?: string | null;
  strCountry?: string | null;
}

export interface SearchMeal extends MealSummary {
  strCategory: string | null;
  strArea: string | null;
  strCountry: string | null;
}

export interface Ingredient {
  ingredient: string;
  measure: string;
}
