import Link from "next/link";
import { buildFilterUrl, removeFromArray } from "@/lib/utils";

/**
 * Props for the {@link ActiveFilters} component.
 */
export interface ActiveFiltersProps {
  /** Array of currently selected category filter names. */
  selectedCategories: readonly string[];
  /** Array of currently selected area/cuisine filter names. */
  selectedAreas: readonly string[];
  /** Active search query preserved when removing individual or all filters. */
  searchQuery?: string;
}

/**
 * Displays active category and area filters as dismissible badge links alongside
 * a trailing `"Clear all"` link, preserving `searchQuery` and omitting pagination
 * so removing filters resets to page 1. Returns `null` when no filters are active.
 */
export default function ActiveFilters({
  selectedCategories,
  selectedAreas,
  searchQuery = "",
}: ActiveFiltersProps) {
  if (selectedCategories.length === 0 && selectedAreas.length === 0) {
    return null;
  }

  const clearAllUrl = buildFilterUrl({ searchQuery });

  return (
    <ul
      aria-label="Active filters"
      className="mb-4 flex flex-wrap items-center gap-2"
    >
      {selectedCategories.map((category) => (
        <li key={`category-${category}`}>
          <FilterBadge
            variant="blue"
            label="Category"
            value={category}
            removeUrl={buildFilterUrl({
              categories: removeFromArray(selectedCategories, category),
              areas: selectedAreas,
              searchQuery,
            })}
          />
        </li>
      ))}
      {selectedAreas.map((area) => (
        <li key={`area-${area}`}>
          <FilterBadge
            variant="green"
            label="Area"
            value={area}
            removeUrl={buildFilterUrl({
              categories: selectedCategories,
              areas: removeFromArray(selectedAreas, area),
              searchQuery,
            })}
          />
        </li>
      ))}
      <li>
        <Link
          href={clearAllUrl}
          scroll={false}
          className="inline-flex items-center min-h-8 px-2.5 py-1 rounded-md text-sm font-medium text-blue-700 hover:text-blue-900 underline border border-transparent transition-colors"
        >
          Clear all
        </Link>
      </li>
    </ul>
  );
}

interface FilterBadgeProps {
  variant: "blue" | "green";
  label: string;
  value: string;
  removeUrl: string;
}

const BADGE_VARIANT_CLASSES: Record<FilterBadgeProps["variant"], string> = {
  blue: "bg-blue-100 text-blue-900 hover:bg-blue-200",
  green: "bg-green-100 text-green-900 hover:bg-green-200",
};

function FilterBadge({ variant, label, value, removeUrl }: FilterBadgeProps) {
  return (
    <Link
      href={removeUrl}
      scroll={false}
      className={`inline-flex items-center gap-1.5 min-h-8 px-3 py-1 rounded-full text-sm font-medium border border-transparent transition-colors ${BADGE_VARIANT_CLASSES[variant]}`}
    >
      <span className="sr-only">Remove </span>
      <span>
        {label}: {value}
      </span>
      <span aria-hidden="true">×</span>
    </Link>
  );
}
