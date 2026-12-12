import { useId, useState, type SyntheticEvent } from "react";
import Link from "next/link";
import { RECIPE_SEARCH_FORM_ID } from "@/components/SearchBar";
import { useIsLg } from "@/hooks/useIsLg";
import { buildFilterUrl } from "@/lib/utils";

/**
 * Props for the {@link FilterPanel} component.
 */
export interface FilterPanelProps {
  /** Available canonical meal categories. */
  categories: readonly string[];
  /** Available canonical meal areas/cuisines. */
  areas: readonly string[];
  /** Currently selected category filter values. */
  selectedCategories: readonly string[];
  /** Currently selected area filter values. */
  selectedAreas: readonly string[];
  /** Called when a category checkbox is toggled. */
  onToggleCategory: (category: string) => void;
  /** Called when an area checkbox is toggled. */
  onToggleArea: (area: string) => void;
  /** Active search query preserved in the `"Clear all"` link. */
  searchQuery?: string;
  /** HTML form `id` targeted via `form={formId}` (ADR-002). */
  formId?: string;
  /** Whether the URL contains raw category/area parameters (even if unmatched). */
  hasRawFilterParams?: boolean;
}

/**
 * Controlled progressive multi-select category and cuisine/area filter panel.
 * Associates every checkbox and the `<noscript>` submit button with the unified
 * search `GET` form via `form={formId}` (ADR-002), renders open on desktop SSR,
 * and collapses inside a native `<details>` disclosure on mobile viewports.
 */
export default function FilterPanel({
  categories,
  areas,
  selectedCategories,
  selectedAreas,
  onToggleCategory,
  onToggleArea,
  searchQuery = "",
  formId = RECIPE_SEARCH_FORM_ID,
  hasRawFilterParams = false,
}: FilterPanelProps) {
  const idPrefix = useId();
  const isLg = useIsLg();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isOpen = isLg ? true : mobileOpen;
  const activeFilterCount = selectedCategories.length + selectedAreas.length;
  const showClearAll = activeFilterCount > 0 || hasRawFilterParams;
  const clearFiltersUrl = buildFilterUrl({ searchQuery });

  const handleToggle = (event: SyntheticEvent<HTMLDetailsElement>) => {
    if (!isLg) {
      setMobileOpen(event.currentTarget.open);
    }
  };

  return (
    <aside
      aria-label="Filter meals"
      className="bg-white rounded-lg border border-gray-200 shadow-sm"
    >
      <details open={isOpen} onToggle={handleToggle} className="group">
        <summary className="lg:hidden flex items-center justify-between gap-2 px-5 py-4 min-h-11 font-semibold text-gray-900 cursor-pointer list-none [&::-webkit-details-marker]:hidden rounded-lg">
          <span>
            Filters
            {activeFilterCount > 0 ? ` (${activeFilterCount} active)` : ""}
          </span>
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-5 w-5 shrink-0 text-gray-600 transition-transform group-open:rotate-180"
          >
            <path
              fillRule="evenodd"
              d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
              clipRule="evenodd"
            />
          </svg>
        </summary>

        <div className="px-5 pb-5 lg:pt-5 space-y-6">
          <div
            className={
              showClearAll
                ? "flex flex-wrap items-center justify-between gap-2"
                : "hidden lg:flex lg:items-center lg:justify-between lg:gap-2"
            }
          >
            <h2 className="hidden lg:block text-lg font-semibold text-gray-900">
              Filters
            </h2>
            {showClearAll ? (
              <Link
                href={clearFiltersUrl}
                scroll={false}
                className="inline-flex items-center min-h-8 px-2 py-1 text-sm font-medium text-blue-700 hover:text-blue-900 underline rounded border border-transparent"
              >
                Clear all
              </Link>
            ) : null}
          </div>

          <FilterCheckboxGroup
            legend="Category"
            name="category"
            options={categories}
            selectedValues={selectedCategories}
            formId={formId}
            idPrefix={`${idPrefix}-category`}
            emptyMessage="No categories available."
            onToggleOption={onToggleCategory}
          />

          <FilterCheckboxGroup
            legend="Cuisine / Area"
            name="area"
            options={areas}
            selectedValues={selectedAreas}
            formId={formId}
            idPrefix={`${idPrefix}-area`}
            emptyMessage="No cuisines or areas available."
            onToggleOption={onToggleArea}
          />

          <noscript>
            <button
              type="submit"
              form={formId}
              className="w-full min-h-11 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg border border-transparent transition-colors cursor-pointer"
            >
              Apply Filters
            </button>
          </noscript>
        </div>
      </details>
    </aside>
  );
}

interface FilterCheckboxGroupProps {
  legend: string;
  name: "category" | "area";
  options: readonly string[];
  selectedValues: readonly string[];
  formId: string;
  idPrefix: string;
  emptyMessage: string;
  onToggleOption: (value: string) => void;
}

function FilterCheckboxGroup({
  legend,
  name,
  options,
  selectedValues,
  formId,
  idPrefix,
  emptyMessage,
  onToggleOption,
}: FilterCheckboxGroupProps) {
  const selectedSet = new Set(selectedValues);

  return (
    <fieldset form={formId} className="min-w-0 border-0 p-0 m-0">
      <legend className="text-sm font-semibold text-gray-900 mb-2">
        {legend}
      </legend>
      {options.length === 0 ? (
        <p className="text-sm text-gray-600">{emptyMessage}</p>
      ) : (
        <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
          {options.map((option, index) => {
            const inputId = `${idPrefix}-${index}`;
            return (
              <label
                key={option}
                htmlFor={inputId}
                className="flex items-center gap-2.5 min-h-9 px-1.5 py-1 rounded text-sm text-gray-800 hover:bg-gray-50 cursor-pointer"
              >
                <input
                  id={inputId}
                  type="checkbox"
                  name={name}
                  value={option}
                  form={formId}
                  checked={selectedSet.has(option)}
                  onChange={() => onToggleOption(option)}
                  className="h-4 w-4 shrink-0 rounded border-gray-500 text-blue-600 accent-blue-600"
                />
                <span className="break-words">{option}</span>
              </label>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}
