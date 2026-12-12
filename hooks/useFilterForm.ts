import { useState } from "react";
import { useRouter } from "next/router";
import { buildFilterUrl, removeFromArray } from "@/lib/utils";

/**
 * Shared client-side form state for meal search and multi-select filters.
 */
export interface FilterFormValues {
  search: string;
  categories: string[];
  areas: string[];
}

/**
 * Committed SSR/URL parameters used to initialise and re-synchronise {@link useFilterForm}.
 */
export interface UseFilterFormOptions {
  initialSearch?: string;
  initialCategories?: readonly string[];
  initialAreas?: readonly string[];
}

/**
 * View-model state and actions returned by {@link useFilterForm}.
 */
export interface UseFilterFormReturn {
  values: FilterFormValues;
  setSearch: (nextSearch: string) => void;
  toggleCategory: (category: string) => void;
  toggleArea: (area: string) => void;
  submitSearch: () => void;
}

/**
 * Shared view-model hook coordinating `SearchBar` and `FilterPanel` form state
 * with optimistic checkbox updates, draft search preservation across filter
 * toggles, and render-phase re-synchronisation when committed URL props change.
 */
export function useFilterForm({
  initialSearch = "",
  initialCategories = [],
  initialAreas = [],
}: UseFilterFormOptions = {}): UseFilterFormReturn {
  const router = useRouter();
  const committedKey = JSON.stringify([
    initialSearch,
    initialCategories,
    initialAreas,
  ]);
  const [prevCommittedKey, setPrevCommittedKey] = useState(committedKey);
  const [values, setValues] = useState<FilterFormValues>(() => ({
    search: initialSearch,
    categories: [...initialCategories],
    areas: [...initialAreas],
  }));

  if (committedKey !== prevCommittedKey) {
    setPrevCommittedKey(committedKey);
    setValues({
      search: initialSearch,
      categories: [...initialCategories],
      areas: [...initialAreas],
    });
  }

  const navigate = (nextValues: FilterFormValues) => {
    const nextUrl = buildFilterUrl({
      searchQuery: nextValues.search,
      categories: nextValues.categories,
      areas: nextValues.areas,
    });

    void router.push(nextUrl, undefined, { scroll: false });
  };

  const setSearch = (nextSearch: string) => {
    setValues((current) => ({
      ...current,
      search: nextSearch,
    }));
  };

  const toggleCategory = (category: string) => {
    const nextCategories = values.categories.includes(category)
      ? removeFromArray(values.categories, category)
      : [...values.categories, category];
    const nextValues: FilterFormValues = {
      ...values,
      categories: nextCategories,
    };

    setValues(nextValues);
    navigate(nextValues);
  };

  const toggleArea = (area: string) => {
    const nextAreas = values.areas.includes(area)
      ? removeFromArray(values.areas, area)
      : [...values.areas, area];
    const nextValues: FilterFormValues = {
      ...values,
      areas: nextAreas,
    };

    setValues(nextValues);
    navigate(nextValues);
  };

  const submitSearch = () => {
    navigate(values);
  };

  return {
    values,
    setSearch,
    toggleCategory,
    toggleArea,
    submitSearch,
  };
}
