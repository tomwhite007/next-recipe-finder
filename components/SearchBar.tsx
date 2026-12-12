import { useId, type FormEvent } from "react";
import { MAX_SEARCH_LENGTH } from "@/lib/schemas/query";

/** Shared HTML form identifier associating external filter controls (ADR-002). */
export const RECIPE_SEARCH_FORM_ID = "recipe-search-form";

/**
 * Props for the {@link SearchBar} component.
 */
export interface SearchBarProps {
  /** Controlled search query value. */
  value: string;
  /** Called whenever the user edits the search input. */
  onChange: (nextValue: string) => void;
  /** Called on JavaScript-enhanced form submission. */
  onSubmit: () => void;
  /** Placeholder text displayed inside the search input. */
  placeholder?: string;
  /** HTML form `id` targeted by external controls via `form={formId}`. */
  formId?: string;
}

/**
 * Controlled meal search form wrapped in a native `<search>` landmark.
 * Submits via standard `GET /` without JavaScript (collecting external
 * `FilterPanel` controls via `form={formId}` per ADR-002) and delegates
 * JavaScript-enhanced submissions to the shared form view-model via `onSubmit`.
 */
export default function SearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = "Search for meals...",
  formId = RECIPE_SEARCH_FORM_ID,
}: SearchBarProps) {
  const inputId = useId();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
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
              id={inputId}
              type="search"
              name="search"
              value={value}
              onChange={(event) => onChange(event.target.value)}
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
