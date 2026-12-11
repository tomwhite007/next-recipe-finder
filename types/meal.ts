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

export interface Category {
  idCategory: string;
  strCategory: string;
  strCategoryThumb: string;
  strCategoryDescription: string;
}

export interface Area {
  strArea: string;
}

export interface Ingredient {
  ingredient: string;
  measure: string;
}

export interface MealResponse {
  meals: Meal[] | null;
}

export interface MealSummaryResponse {
  meals: MealSummary[] | null;
}

export interface CategoryResponse {
  categories: Category[];
}

export interface AreaResponse {
  meals: Area[];
}

export interface MealFilters {
  categories?: string[];
  areas?: string[];
  ingredients?: string[];
}
