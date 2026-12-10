import Link from "next/link";
import { buildFilterUrl, removeFromArray } from "@/lib/utils";

/**
 * Props for the ActiveFilters component
 */
interface ActiveFiltersProps {
  /** Array of currently selected category filter names */
  selectedCategories: string[];
  /** Array of currently selected area/cuisine filter names */
  selectedAreas: string[];
}
/**
 * ActiveFilters Component
 *
 * Displays currently active filters as dismissible badges.
 * Each badge shows the filter type (Category/Area) and value,
 * and clicking a badge removes that filter by navigating to a new URL.
 * Returns null if no filters are active.
 *
 * Features:
 * - Color-coded badges (blue for categories, green for areas)
 * - Click to remove individual filters
 * - Automatically updates URL to reflect filter changes
 * - Accessible with proper ARIA labels
 *
 * @example
 * ```tsx
 * <ActiveFilters
 *   selectedCategories={["Beef", "Dessert"]}
 *   selectedAreas={["Italian", "Chinese"]}
 * />
 * ```
 */
export default function ActiveFilters({
  selectedCategories,
  selectedAreas,
}: ActiveFiltersProps) {
  if (selectedCategories.length === 0 && selectedAreas.length === 0) {
    return null;
  }

  return (
    <FilterBadgeGroup>
      {selectedCategories.map((category) => (
        <FilterBadge
          key={`category-${category}`}
          variant="blue"
          label="Category"
          value={category}
          removeUrl={buildFilterUrl({
            categories: removeFromArray(selectedCategories, category),
            areas: selectedAreas,
          })}
        />
      ))}
      {selectedAreas.map((area) => (
        <FilterBadge
          key={`area-${area}`}
          variant="green"
          label="Area"
          value={area}
          removeUrl={buildFilterUrl({
            categories: selectedCategories,
            areas: removeFromArray(selectedAreas, area),
          })}
        />
      ))}
    </FilterBadgeGroup>
  );
}

// Active filter sub-components

interface FilterBadgeGroupProps {
  children: React.ReactNode;
}

function FilterBadgeGroup({ children }: FilterBadgeGroupProps) {
  return <div className="mb-4 flex flex-wrap gap-2">{children}</div>;
}

interface FilterBadgeProps {
  variant: "blue" | "green";
  label: string;
  value: string;
  removeUrl: string;
}

function FilterBadge({ variant, label, value, removeUrl }: FilterBadgeProps) {
  const variants = {
    blue: {
      badge: "bg-blue-100 text-blue-800",
      hover: "hover:bg-blue-200",
    },
    green: {
      badge: "bg-green-100 text-green-800",
      hover: "hover:bg-green-200",
    },
  };

  return (
    <Link
      href={removeUrl}
      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm transition-colors ${variants[variant].badge} ${variants[variant].hover}`}
      aria-label={`Remove ${value} filter`}
    >
      <span>
        {label}: {value}
      </span>
      <span aria-hidden="true">×</span>
    </Link>
  );
}
