import type { Category, Area } from "@/types/meal";

/**
 * Props for the FilterPanel component
 */
interface FilterPanelProps {
  /** Array of available category options */
  categories: Category[];
  /** Array of available area/cuisine options */
  areas: Area[];
}

/**
 * FilterPanel Component (Placeholder)
 *
 * Placeholder component for filter functionality.
 * To be implemented with category and area/cuisine filters.
 *
 **/
export default function FilterPanel({}: FilterPanelProps) {
  return (
    <div className="bg-white rounded-lg shadow-md p-6">
      <h2 className="text-xl font-semibold text-gray-900 mb-4">Filters</h2>
      <p className="text-sm text-gray-500">
        Filter controls will be implemented here.
      </p>
    </div>
  );
}
