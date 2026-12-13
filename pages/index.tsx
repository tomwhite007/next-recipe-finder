import type { ServerResponse } from "node:http";
import type { GetServerSideProps } from "next";
import Head from "next/head";
import ActiveFilters from "@/components/ActiveFilters";
import EmptyState from "@/components/EmptyState";
import FilterPanel from "@/components/FilterPanel";
import MealCard from "@/components/MealCard";
import Pagination from "@/components/Pagination";
import SearchBar, { RECIPE_SEARCH_FORM_ID } from "@/components/SearchBar";
import { useIsRouteLoading } from "@/components/layout/RouteLoadingContext";
import ErrorBanner from "@/components/ui/ErrorBanner";
import { useFilterForm } from "@/hooks/useFilterForm";
import type { MealCardDto } from "@/lib/domain/meal";
import { DEFAULT_PAGE_SIZE, paginateItems } from "@/lib/domain/pagination";
import { parseSearchParams } from "@/lib/schemas/query";
import {
  getAreas,
  getCategories,
  searchAndFilterMeals,
  type SearchAndFilterResult,
  type ServiceResult,
} from "@/lib/services/mealdb";
import { buildFilterUrl } from "@/lib/utils";

/**
 * Serialisable props passed from `getServerSideProps` to the homepage component.
 */
export interface HomeProps {
  meals: MealCardDto[];
  totalMeals: number;
  currentPage: number;
  totalPages: number;
  categories: string[];
  areas: string[];
  searchQuery: string;
  selectedCategories: string[];
  selectedAreas: string[];
  hasActiveQuery: boolean;
  hasRawFilterParams: boolean;
  currentUrl: string;
  errorMessage: string | null;
  metadataErrorMessage: string | null;
}

const DEFAULT_CACHE_HEADER =
  "public, s-maxage=3600, stale-while-revalidate=86400";
const DEFAULT_CDN_CACHE_HEADER =
  "public, durable, s-maxage=3600, stale-while-revalidate=86400";
const ACTIVE_CACHE_HEADER =
  "public, s-maxage=60, stale-while-revalidate=300";
const ACTIVE_CDN_CACHE_HEADER =
  "public, durable, s-maxage=60, stale-while-revalidate=300";

function buildMetadataErrorMessage(
  categoriesOk: boolean,
  areasOk: boolean,
): string | null {
  if (categoriesOk && areasOk) {
    return null;
  }
  if (!categoriesOk && !areasOk) {
    return "Filter options are temporarily unavailable. You can still search by meal name or try again.";
  }
  if (!categoriesOk) {
    return "Category filters are temporarily unavailable. You can still search or filter by cuisine.";
  }
  return "Cuisine filters are temporarily unavailable. You can still search or filter by category.";
}

function formatResultsSummary(
  totalMeals: number,
  currentPage: number,
  totalPages: number,
): string {
  const mealLabel = totalMeals === 1 ? "meal" : "meals";
  if (totalPages > 1) {
    return `Found ${totalMeals} ${mealLabel} (Page ${currentPage} of ${totalPages})`;
  }
  return `Found ${totalMeals} ${mealLabel}`;
}

function buildPageTitle(
  searchQuery: string,
  hasActiveQuery: boolean,
  currentPage: number,
): string {
  if (!hasActiveQuery) {
    return "Recipe Finder";
  }

  const pageSuffix = currentPage > 1 ? ` (Page ${currentPage})` : "";
  if (searchQuery.length > 0) {
    return `${searchQuery}${pageSuffix} | Recipe Finder`;
  }

  return `Filtered Recipes${pageSuffix} | Recipe Finder`;
}

function applyCacheHeaders(
  res: ServerResponse,
  options: { hasActiveQuery: boolean; hasAnyFailure: boolean },
): void {
  if (options.hasAnyFailure) {
    res.setHeader("Cache-Control", "no-store");
    return;
  }

  if (!options.hasActiveQuery) {
    res.setHeader("Cache-Control", DEFAULT_CACHE_HEADER);
    res.setHeader("Netlify-CDN-Cache-Control", DEFAULT_CDN_CACHE_HEADER);
    return;
  }

  res.setHeader("Cache-Control", ACTIVE_CACHE_HEADER);
  res.setHeader("Netlify-CDN-Cache-Control", ACTIVE_CDN_CACHE_HEADER);
}

/**
 * Fetches filter metadata and optional search/filter meal results on the server,
 * clamping pagination and configuring tiered HTTP/CDN cache headers.
 */
export const getServerSideProps: GetServerSideProps<HomeProps> = async (
  context,
) => {
  const parsed = parseSearchParams(context.query);
  const hasRawFilterParams =
    parsed.categories.length > 0 || parsed.areas.length > 0;

  let categoriesResult: ServiceResult<string[]>;
  let areasResult: ServiceResult<string[]>;
  let searchResult: ServiceResult<SearchAndFilterResult> | null = null;
  let errorMessage: string | null = null;

  if (!parsed.hasActiveQuery) {
    [categoriesResult, areasResult] = await Promise.all([
      getCategories(),
      getAreas(),
    ]);
  } else if (!hasRawFilterParams) {
    [categoriesResult, areasResult, searchResult] = await Promise.all([
      getCategories(),
      getAreas(),
      searchAndFilterMeals({ search: parsed.search }),
    ]);
  } else {
    [categoriesResult, areasResult] = await Promise.all([
      getCategories(),
      getAreas(),
    ]);

    const missingRequiredCategories =
      parsed.categories.length > 0 && !categoriesResult.ok;
    const missingRequiredAreas = parsed.areas.length > 0 && !areasResult.ok;

    if (missingRequiredCategories || missingRequiredAreas) {
      errorMessage =
        "We could not load the selected filters right now. Please try again shortly.";
    } else {
      searchResult = await searchAndFilterMeals({
        search: parsed.search,
        categories: parsed.categories,
        areas: parsed.areas,
        availableCategories: categoriesResult.ok
          ? categoriesResult.data
          : undefined,
        availableAreas: areasResult.ok ? areasResult.data : undefined,
      });
    }
  }

  const categories = categoriesResult.ok ? categoriesResult.data : [];
  const areas = areasResult.ok ? areasResult.data : [];
  const metadataErrorMessage = buildMetadataErrorMessage(
    categoriesResult.ok,
    areasResult.ok,
  );

  let meals: MealCardDto[] = [];
  let totalMeals = 0;
  let currentPage = 1;
  let totalPages = 0;
  let selectedCategories: string[] = [];
  let selectedAreas: string[] = [];

  if (searchResult !== null) {
    if (!searchResult.ok) {
      errorMessage =
        "We could not load recipes right now. Please try again shortly.";
    } else {
      const paginated = paginateItems(
        searchResult.data.meals,
        parsed.page,
        DEFAULT_PAGE_SIZE,
      );
      meals = paginated.items;
      totalMeals = paginated.totalItems;
      currentPage = paginated.currentPage;
      totalPages = paginated.totalPages;
      selectedCategories = searchResult.data.appliedCategories;
      selectedAreas = searchResult.data.appliedAreas;
    }
  }

  const currentUrl =
    errorMessage !== null
      ? buildFilterUrl({
          searchQuery: parsed.search,
          categories: parsed.categories,
          areas: parsed.areas,
          page: parsed.page,
        })
      : !parsed.hasActiveQuery
        ? "/"
        : buildFilterUrl({
            searchQuery: parsed.search,
            categories: selectedCategories,
            areas: selectedAreas,
            page: currentPage,
          });

  applyCacheHeaders(context.res, {
    hasActiveQuery: parsed.hasActiveQuery,
    hasAnyFailure: errorMessage !== null || metadataErrorMessage !== null,
  });

  return {
    props: {
      meals,
      totalMeals,
      currentPage,
      totalPages,
      categories,
      areas,
      searchQuery: parsed.search,
      selectedCategories,
      selectedAreas,
      hasActiveQuery: parsed.hasActiveQuery,
      hasRawFilterParams,
      currentUrl,
      errorMessage,
      metadataErrorMessage,
    },
  };
};

interface SearchResultsSectionProps {
  children: React.ReactNode;
}

function SearchResultsSection({ children }: SearchResultsSectionProps) {
  const isRouteLoading = useIsRouteLoading();

  return (
    <section
      aria-label="Search results"
      aria-busy={isRouteLoading ? "true" : undefined}
      className="min-w-0 flex-1"
    >
      {children}
    </section>
  );
}

/**
 * Recipe Finder homepage integrating the progressive GET search bar,
 * responsive filter sidebar, active filter badges, meal grid, and pagination.
 */
export default function Home({
  meals,
  totalMeals,
  currentPage,
  totalPages,
  categories,
  areas,
  searchQuery,
  selectedCategories,
  selectedAreas,
  hasActiveQuery,
  hasRawFilterParams,
  currentUrl,
  errorMessage,
  metadataErrorMessage,
}: HomeProps) {
  const { values, setSearch, toggleCategory, toggleArea, submitSearch } =
    useFilterForm({
      initialSearch: searchQuery,
      initialCategories: selectedCategories,
      initialAreas: selectedAreas,
    });

  const pageTitle = buildPageTitle(searchQuery, hasActiveQuery, currentPage);
  const resultsSummaryText = formatResultsSummary(
    totalMeals,
    currentPage,
    totalPages,
  );
  const liveAnnouncement =
    errorMessage !== null || !hasActiveQuery
      ? ""
      : totalMeals === 0
        ? "No meals found."
        : resultsSummaryText;

  return (
    <>
      <Head>
        <title>{pageTitle}</title>
      </Head>

      <div className="mb-8">
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-2">
          Recipe Finder
        </h1>
        <p className="text-gray-600">
          Search and discover delicious meals from around the world
        </p>
      </div>

      <div className="mb-6">
        <SearchBar
          value={values.search}
          onChange={setSearch}
          onSubmit={submitSearch}
          formId={RECIPE_SEARCH_FORM_ID}
        />
      </div>

      <div className="flex flex-col lg:flex-row lg:items-start gap-6 lg:gap-8">
        <div className="w-full lg:w-64 xl:w-72 shrink-0">
          <FilterPanel
            categories={categories}
            areas={areas}
            selectedCategories={values.categories}
            selectedAreas={values.areas}
            onToggleCategory={toggleCategory}
            onToggleArea={toggleArea}
            searchQuery={searchQuery}
            formId={RECIPE_SEARCH_FORM_ID}
            hasRawFilterParams={hasRawFilterParams}
          />
        </div>

        <SearchResultsSection>
          <div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="sr-only"
          >
            {liveAnnouncement}
          </div>

          {metadataErrorMessage !== null && errorMessage === null ? (
            <div className="mb-6">
              <ErrorBanner
                title="Some filters are unavailable"
                message={metadataErrorMessage}
                retryHref={currentUrl}
              />
            </div>
          ) : null}

          <ActiveFilters
            selectedCategories={selectedCategories}
            selectedAreas={selectedAreas}
            searchQuery={searchQuery}
          />

          {errorMessage !== null ? (
            <ErrorBanner
              title="Unable to load recipes"
              message={errorMessage}
              retryHref={currentUrl}
              resetHref={hasActiveQuery ? "/" : undefined}
            />
          ) : meals.length === 0 ? (
            <EmptyState
              searchQuery={searchQuery}
              selectedCategories={selectedCategories}
              selectedAreas={selectedAreas}
              hasActiveQuery={hasActiveQuery}
            />
          ) : (
            <>
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                {resultsSummaryText}
              </h2>

              <ul className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-6">
                {meals.map((meal, index) => (
                  <li key={meal.id}>
                    <MealCard
                      id={meal.id}
                      name={meal.name}
                      thumbnail={meal.thumbnail}
                      category={meal.category}
                      area={meal.area}
                      isPriority={index < 3}
                      returnPath={currentUrl}
                    />
                  </li>
                ))}
              </ul>

              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                searchQuery={searchQuery}
                selectedCategories={selectedCategories}
                selectedAreas={selectedAreas}
              />
            </>
          )}
        </SearchResultsSection>
      </div>
    </>
  );
}
