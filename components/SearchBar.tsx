import { useId, useState, type FormEvent, type RefObject } from "react";
import { useRouter } from "next/router";
import { MAX_SEARCH_LENGTH } from "@/lib/schemas/query";
import { buildFilterUrl } from "@/lib/utils";

/** Shared HTML form identifier associating external filter controls (ADR-002). */
export const RECIPE_SEARCH_FORM_ID = "recipe-search-form";

/**
 * Props for the {@link SearchBar} component.
 */
export interface SearchBarProps {
  /** Committed search query from SSR/URL props used to initialise and reset draft input. */
  searchQuery?: string;
  /** Optional ref exposing the search `<input>` so `FilterPanel` can read draft text on click. */
  inputRef?: RefObject<HTMLInputElement | null>;
  /** Placeholder text displayed inside the search input. */
  placeholder?: string;
  /** HTML form `id` targeted by external controls via `form={formId}`. */
  formId?: string;
}

/**
 * Controlled meal search form wrapped in a native `<search>` landmark.
 * Submits via standard `GET /` without JavaScript (collecting external
 * `FilterPanel` controls via `form={formId}` per ADR-002) and reads
 * `FormData` on JavaScript-enhanced submit so active/optimistic filters
 * are included without lifting draft search state.
 */
export default function SearchBar({
  searchQuery = "",
  inputRef,
  placeholder = "Search for meals...",
  formId = RECIPE_SEARCH_FORM_ID,
}: SearchBarProps) {
  const router = useRouter();
  const inputId = useId();
  const [prevSearchQuery, setPrevSearchQuery] = useState(searchQuery);
  const [draftSearch, setDraftSearch] = useState(searchQuery);

  // Re-synchronise draft input during render when committed SSR props change,
  // avoiding useEffect cascade renders on URL navigation.
  if (searchQuery !== prevSearchQuery) {
    setPrevSearchQuery(searchQuery);
    setDraftSearch(searchQuery);
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    // Collect external form={formId} checkboxes via native FormData (ADR-002 / ADR-007).
    const formData = new FormData(event.currentTarget);
    const categories = formData
      .getAll("category")
      .filter((entry): entry is string => typeof entry === "string");
    const areas = formData
      .getAll("area")
      .filter((entry): entry is string => typeof entry === "string");

    const nextUrl = buildFilterUrl({
      searchQuery: draftSearch,
      categories,
      areas,
    });

    void router.push(nextUrl, undefined, { scroll: false });
  };

  return (
    <search aria-label="Search meals">
      <form
        id={formId}
        method="GET"
        action="/"
        onSubmit={handleSubmit}
        className="w-full"
      >
        <div className="flex flex-wrap sm:flex-nowrap gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor={inputId} className="sr-only">
              Search for meals
            </label>
            <input
              ref={inputRef}
              id={inputId}
              type="search"
              name="search"
              value={draftSearch}
              onChange={(event) => setDraftSearch(event.target.value)}
              placeholder={placeholder}
              maxLength={MAX_SEARCH_LENGTH}
              enterKeyHint="search"
              className="w-full min-h-11 px-4 py-2 text-base text-gray-900 bg-white border border-gray-500 rounded-lg placeholder:text-gray-500"
            />
          </div>
          <button
            type="submit"
            className="min-h-11 px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg border border-transparent transition-colors cursor-pointer"
          >
            Search
          </button>
        </div>
      </form>
    </search>
  );
}
