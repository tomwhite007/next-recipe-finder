import Link from "next/link";

/**
 * Props for the {@link EmptyState} component.
 */
export interface EmptyStateProps {
  /** Current search query text. */
  searchQuery?: string;
  /** Selected category filter names. */
  selectedCategories?: readonly string[];
  /** Selected area/cuisine filter names. */
  selectedAreas?: readonly string[];
  /** Explicit flag indicating an active query even when raw filter params were unmatched. */
  hasActiveQuery?: boolean;
}

const EMPTY_STATE_VARIANTS = {
  filtered: {
    container: "border-red-200 bg-red-50",
    messageText: "text-red-900 font-medium",
    message: "No meals found. Try adjusting your search or filters.",
  },
  initial: {
    container: "border-gray-200 bg-gray-100",
    messageText: "text-gray-700",
    message: "Search for a meal or use filters to discover recipes!",
  },
} as const;

/**
 * Displays an appropriate message when no meals are shown, distinguishing the
 * initial unfiltered prompt from an empty search/filter result with a progressive reset link.
 */
export default function EmptyState({
  searchQuery = "",
  selectedCategories = [],
  selectedAreas = [],
  hasActiveQuery,
}: EmptyStateProps) {
  const isFilteredEmpty =
    hasActiveQuery ??
    (searchQuery.trim().length > 0 ||
      selectedCategories.length > 0 ||
      selectedAreas.length > 0);

  const variant = isFilteredEmpty
    ? EMPTY_STATE_VARIANTS.filtered
    : EMPTY_STATE_VARIANTS.initial;

  return (
    <div
      className={`rounded-lg border px-6 py-10 sm:p-12 text-center ${variant.container}`}
    >
      <p className={`text-lg ${variant.messageText}`}>{variant.message}</p>

      {isFilteredEmpty ? (
        <div className="mt-5">
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-10 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium border border-transparent transition-colors"
          >
            Clear search and filters
          </Link>
        </div>
      ) : null}
    </div>
  );
}
