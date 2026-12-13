# Block 6: Homepage SSR, Meal Grid, Pagination & Empty/Error States

**Source Plan:** `docs/Assessment-Plan.md` (Block 6)  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-001](../DECISIONS.md#adr-001-standardise-on-a-light-only-palette), [ADR-002](../DECISIONS.md#adr-002-unified-get-form-via-html5-form-attribute), [ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes), [ADR-004](../DECISIONS.md#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication), [ADR-005](../DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis))  
**Requirements Covered:** `REQUIREMENTS.md` 1.1–1.5, 2.1–2.6, 3.1–3.4, 4.1–4.7, 6.1–6.3 (HTTP/CDN and service caching), 7.1, 8.1 (component and SSR page tests), General Must Haves (TypeScript, `getServerSideProps` SSR, progressive enhancement, clean structure), Bonus Points (WCAG 2.2 AA accessibility, semantic HTML, graceful JS enhancements)  
**Suggested Commit:** `feat(home): wire SSR search/filter/pagination and refine MealCard/Pagination`

---

## Goal

Wire `pages/index.tsx` `getServerSideProps` to the Block 1 domain/schema layer and Block 3 cached TheMealDB service layer, integrate the Block 4 `RouteLoadingContext` and Block 5 `useFilterForm` / `SearchBar` / `FilterPanel` / `ActiveFilters` components into the responsive two-column homepage layout, refine `MealCard`, `Pagination`, and `EmptyState` for WCAG 2.2 AA accessibility and LCP hygiene, add a progressive retryable `ErrorBanner` for upstream failures, and deliver behavioural RTL and Node `getServerSideProps` test suites (per ADR-003).

---

## Already Completed in Previous Blocks

- **`lib/schemas/query.ts` (Block 1):** `parseSearchParams` safely normalises `search`, repeatable `category`/`area` arrays, `page`, and `hasActiveQuery` within `MAX_SEARCH_LENGTH = 200`, `MAX_FILTER_VALUES = 50`, and `MAX_FILTER_VALUE_LENGTH = 100`.
- **`lib/domain/pagination.ts` (Block 1):** `DEFAULT_PAGE_SIZE = 12` and `paginateItems` slice items and clamp out-of-range page numbers cleanly.
- **`lib/domain/meal.ts` (Blocks 1, 3b, 3c):** `MealCardDto` (`{ id, name, thumbnail: string | null, category: string | null, area: string | null }`) provides `strArea ?? strCountry` fallback, trimmed `strMeal`, and validated `safeMealThumbUrl`.
- **`lib/utils.ts` (Block 1):** `buildFilterUrl` (omits trailing `?`, blank values, and redundant `page=1`) and `getSafeReturnPath` (for Block 7 back links).
- **`lib/services/mealdb.ts` (Blocks 3, 3b, 3c):** Cached `getCategories()`, `getAreas()`, and `searchAndFilterMeals({ search, categories, areas, availableCategories, availableAreas })` returning `ServiceResult<T>` discriminated unions, canonicalised `appliedCategories`/`appliedAreas`, Option A `strArea → strCountry[]` resolution, and zero N+1 `lookup.php` calls.
- **`components/layout/Layout.tsx` & `components/layout/RouteLoadingContext.tsx` (Block 4):** Shared page landmarks (`<header>`, `<main id="main-content">`, `<footer>`), delayed route-loading indicator, and `useIsRouteLoading()` hook.
- **`hooks/useFilterForm.ts`, `components/SearchBar.tsx`, `components/FilterPanel.tsx`, `components/ActiveFilters.tsx` (Block 5):** Unified `GET` form (`RECIPE_SEARCH_FORM_ID = "recipe-search-form"`), controlled form view-model hook, responsive `<details open={isLg}>` sidebar with `hasRawFilterParams` support, and accessible dismissible filter pills.

---

## Scope & Non-Goals

- **In scope:**
  - Refining `components/MealCard.tsx` + upgrading `components/MealCard.test.tsx`.
  - Refining `components/Pagination.tsx` + upgrading `components/Pagination.test.tsx`.
  - Refining `components/EmptyState.tsx` + upgrading `components/EmptyState.test.tsx`.
  - Creating `components/ui/ErrorBanner.tsx` + co-located `components/ui/ErrorBanner.test.tsx`.
  - Implementing `pages/index.tsx` (`HomeProps`, `getServerSideProps`, two-column responsive homepage UI, results `role="status"` live region, `aria-busy` results section, `<h2>` results heading, `<ul>`/`<li>` meal grid).
  - Adding route tests under `tests/pages/` (per ADR-003—never inside `pages/`):
    - `tests/pages/index.ssr.test.ts` (`/** @jest-environment node */`) covering `getServerSideProps`, parallel fetching, canonicalisation, pagination clamping, error handling, JSON serialisation safety, and `Cache-Control` / `Netlify-CDN-Cache-Control` headers.
    - `tests/pages/index.test.tsx` (`jsdom`) covering full homepage RTL rendering across default, paginated, single-page, unmatched-filter, upstream-error, partial-metadata-degradation, and route-loading states.
  - Completing the deferred Block 5 visual-review checkpoint on desktop (`lg+`) and mobile (`< lg`) with both JS enabled and JS disabled once wired into `pages/index.tsx`.
  - Zero new npm dependencies.
- **Out of scope:**
  - Implementing `/meals/[id]` (Block 7) — though `MealCard` propagates a canonical `returnPath` (`?from=...`) so Block 7's back `<Link>` works out of the box without JS.
  - Comprehensive `README.md` documentation pass (Block 7b).
  - Playwright E2E, `javaScriptEnabled: false` cross-element form submission verification, and `@axe-core/playwright` audits (Block 8).
  - Netlify deployment config (`netlify.toml`) and optional CI workflow (Block 9).

---

## Ordered Implementation Steps

### 1. Refine `components/MealCard.tsx` (DTO alignment, LCP eager loading, null-thumbnail fallback, `returnPath`, a11y & `forced-colors`)
- Export `export interface MealCardProps` (honouring `typescript-conventions.md` and `@typescript-eslint/consistent-type-definitions`):
  ```ts
  export interface MealCardProps {
    id: string;
    name: string;
    thumbnail: string | null;
    category?: string | null;
    area?: string | null;
    isPriority?: boolean;
    returnPath?: string;
  }
  ```
  (defaulting `isPriority = false`).
- Compute `href`: when `returnPath` is provided and `returnPath !== "/"`, link to `/meals/${encodeURIComponent(id)}?from=${encodeURIComponent(returnPath)}`; otherwise `/meals/${encodeURIComponent(id)}` (providing progressive state preservation for Block 7's `getSafeReturnPath` back link without JS).
- **LCP image hygiene (Next.js 16):** Pass `loading={isPriority ? "eager" : "lazy"}` on `next/image` (avoiding the lazy-load penalty on above-the-fold first-row cards where `index < 3`, whilst reserving `preload` for the single detail hero image in Block 7). Update `sizes` to match the sidebar + 1/2/3-column grid: `"(max-width: 639px) 100vw, (max-width: 1279px) 50vw, 33vw"`.
- **Accessible `alt=""` inside link:** Because the thumbnail sits inside the same `<Link>` as the visible `<h3>{name}</h3>` heading, pass `alt=""` on `<Image>` so screen readers announce the meal name once rather than twice (WCAG 1.1.1 / WAI-ARIA).
- **Null thumbnail fallback:** When `thumbnail === null`, render a uniform-height (`h-48 w-full`) muted placeholder surface (`bg-gray-100 text-gray-600`) displaying `"No image available"` so card geometry remains stable (zero CLS) and `next/image` never receives an invalid `src`.
- **Semantics & `forced-colors`:** Keep `<h3>` for `CardTitle` (paired with `pages/index.tsx`'s `<h2>` results heading—zero skipped heading levels), add `h-full border border-gray-200` on the card `<Link>` (preserving `:focus-visible` outline), render `<CardTags>` only when `Boolean(category || area)`, and style category/area tags with `bg-blue-100 text-blue-900` / `bg-green-100 text-green-900` plus `border border-transparent` (`forced-colors` hygiene).

### 2. Refine `components/Pagination.tsx` (`"Page X of Y"`, `<ul>`/`<li>`, `320px` reflow, WCAG AA disabled contrast)
- Export `export interface PaginationProps` (using `readonly string[]` for `selectedCategories` and `selectedAreas`):
  ```ts
  export interface PaginationProps {
    currentPage: number;
    totalPages: number;
    searchQuery?: string;
    selectedCategories?: readonly string[];
    selectedAreas?: readonly string[];
  }
  ```
- Return `null` when `totalPages <= 1`; defensively clamp `safeCurrentPage = Math.min(Math.max(1, Math.trunc(currentPage)), totalPages)`.
- Wrap `<nav aria-label="Pagination" className="mt-10 mb-8 flex flex-col items-center gap-3">` around:
  1. Explicit `"Page {safeCurrentPage} of {totalPages}"` indicator (`<p className="text-sm font-medium text-gray-700">`) satisfying Req 4.6.
  2. A single `<ul className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">` containing `<li>` items for Previous, each page number / ellipsis, and Next—enabling clean `320px` / 400% zoom reflow (`flex-wrap`) and semantic list item announcements.
- Fix disabled Previous/Next WCAG AA contrast: replace low-contrast `bg-gray-50 text-gray-400` with `border border-gray-300 bg-gray-100 text-gray-600 cursor-not-allowed` (> 6.5:1 contrast) and `aria-disabled="true"`; wrap arrows (`←` / `→`) in `<span aria-hidden="true">` and keep visible `"Previous"` / `"Next"` aligned with `aria-label="Previous page"` / `"Next page"` (WCAG 2.5.3 *Label in Name*).
- Add `border border-transparent` on the active page link (`bg-blue-600 text-white`) for `forced-colors` hygiene, preserve `aria-current="page"`, ensure `>= 40×40px` (`min-w-10 min-h-10`) targets, and build all `href`s via `buildFilterUrl` (preserving search + canonicalised multi-select filters and omitting `page=1` without JS).

### 3. Refine `components/EmptyState.tsx` (Unmatched filter params via `hasActiveQuery`, contrast, progressive reset link)
- Export `export interface EmptyStateProps`:
  ```ts
  export interface EmptyStateProps {
    searchQuery?: string;
    selectedCategories?: readonly string[];
    selectedAreas?: readonly string[];
    hasActiveQuery?: boolean;
  }
  ```
- Compute `const isFilteredEmpty = hasActiveQuery ?? (searchQuery.trim().length > 0 || selectedCategories.length > 0 || selectedAreas.length > 0);` so unmatched/invalid filter URLs (e.g. `/?category=yyy&area=xxx`, where canonicalised selections are empty but `hasActiveQuery` is `true`) render the soft-red `"No meals found. Try adjusting your search or filters."` state rather than the default homepage prompt.
- Improve border/text contrast (`border border-red-200 bg-red-50 text-red-900` vs `border border-gray-200 bg-gray-100 text-gray-700`).
- When `isFilteredEmpty` is `true`, render a progressive `<Link href="/" className="... min-h-10 ... border border-transparent">Clear search and filters</Link>` so users on mobile (where `<details>` may be collapsed) or without JS have a one-click reset.

### 4. Create `components/ui/ErrorBanner.tsx` (Inline retryable upstream error state)
- Export `export interface ErrorBannerProps`:
  ```ts
  export interface ErrorBannerProps {
    title?: string;
    message: string;
    retryHref?: string;
    resetHref?: string;
  }
  ```
  (defaulting `title = "Unable to load recipes"` and `retryHref = "/"`).
- Render `<div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-6">` with an `<h2>` heading (preserving the single `<h1>` on `pages/index.tsx`), accessible `text-gray-800` message (never raw errors or stack traces), and action links:
  - **Progressive `"Try again"` `<Link href={retryHref}>`:** Renders a native `<a href={retryHref}>` in SSR HTML so retrying works 100% without JS (triggering a full `GET` reload to `getServerSideProps`) and satisfies `@next/next/no-html-link-for-pages` with zero ESLint suppressions. In JS-enabled mode, attach an `onClick` handler that preserves modifier/middle clicks (`event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0`) and otherwise calls `event.preventDefault(); void router.replace(retryHref);` so Next.js Pages Router reliably re-runs `getServerSideProps` even when `retryHref` equals the current URL.
  - Optional `"Clear search and filters"` `<Link href={resetHref}>` when `resetHref` is provided.
- Use `min-h-11` targets and `border border-transparent` for `forced-colors` hygiene.

### 5. Implement `pages/index.tsx` (`getServerSideProps`, HTTP caching, two-column responsive layout, live region & `aria-busy`)
- Export `export interface HomeProps` with strictly JSON-serialisable fields (`null` instead of `undefined`):
  ```ts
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
  ```
- Implement `export const getServerSideProps: GetServerSideProps<HomeProps>`:
  1. Parse `context.query` via `parseSearchParams(context.query)` and derive `hasRawFilterParams = parsed.categories.length > 0 || parsed.areas.length > 0`.
  2. Execute parallel I/O with three clean paths avoiding duplicate cold-cache metadata fetches and N+1 lookups:
     - **No active query (`!parsed.hasActiveQuery`):** `Promise.all([getCategories(), getAreas()])`; skip `searchAndFilterMeals`.
     - **Search-only (`parsed.hasActiveQuery && !hasRawFilterParams`):** `Promise.all([getCategories(), getAreas(), searchAndFilterMeals({ search: parsed.search })])` (all three upstream calls run concurrently because no filter allowlist is needed).
     - **Filter-only or search + filters (`parsed.hasActiveQuery && hasRawFilterParams`):** First `await Promise.all([getCategories(), getAreas()])` (populating `ServerCache` including Block 3c's `countriesByArea` map once). If a requested filter type's own metadata fetch failed (`parsed.categories.length > 0 && !categoriesResult.ok` or `parsed.areas.length > 0 && !areasResult.ok`), short-circuit directly to `errorMessage`—never passing `[]` as an allowlist or falsely rejecting valid filters. Otherwise call `searchAndFilterMeals({ search: parsed.search, categories: parsed.categories, areas: parsed.areas, availableCategories: categoriesResult.ok ? categoriesResult.data : undefined, availableAreas: areasResult.ok ? areasResult.data : undefined })`.
  3. Paginate healthy meal results via `paginateItems(searchResult.data.meals, parsed.page, DEFAULT_PAGE_SIZE)` (strictly `12` per page; noting `search.php?s=` caps at 25 meals whilst filter-only queries can span 7+ pages, e.g. 81 Chicken meals).
  4. Build `currentUrl`: when healthy, canonicalise from `{ searchQuery: parsed.search, categories: appliedCategories, areas: appliedAreas, page: paginated.currentPage }`; when errored, preserve `{ searchQuery: parsed.search, categories: parsed.categories, areas: parsed.areas, page: parsed.page }` so `"Try again"` retries the requested query.
  5. **HTTP cache headers (tiered edge TTLs):**
     - **Default unfiltered `/` (`!parsed.hasActiveQuery`, healthy):** set `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400` and `Netlify-CDN-Cache-Control: public, durable, s-maxage=3600, stale-while-revalidate=86400` (1h fresh / 24h SWR — depends solely on slowly changing `categories`/`areas` metadata cached for 24h in `ServerCache` and has the highest cache hit ratio on the site).
     - **Active search/filter/paginated `/?...` (`parsed.hasActiveQuery`, healthy):** set `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` and `Netlify-CDN-Cache-Control: public, durable, s-maxage=60, stale-while-revalidate=300` (1m fresh / 5m SWR).
     - **Any upstream error or partial metadata degradation:** set `Cache-Control: no-store` so errors are never cached by browsers or CDNs.
- Implement `Home` component:
  - Dynamic `<Head><title>...</title></Head>` reflecting active search/page when present, defaulting to `Recipe Finder`.
  - Wire `useFilterForm({ initialSearch: searchQuery, initialCategories: selectedCategories, initialAreas: selectedAreas })` to `<SearchBar>` and `<FilterPanel formId={RECIPE_SEARCH_FORM_ID} hasRawFilterParams={hasRawFilterParams} ... />`.
  - Consume `const isRouteLoading = useIsRouteLoading();` from `RouteLoadingContext`.
  - Layout structure matching reference-app breakpoints:
    - Intro block with single `<h1>Recipe Finder</h1>` + subtitle.
    - Full-width `<SearchBar>` above the two-column grid (`flex flex-col lg:flex-row lg:items-start gap-6 lg:gap-8`).
    - Left sidebar container (`w-full lg:w-64 xl:w-72 shrink-0`) wrapping `<FilterPanel>` (outside `<form>`, linked via `form="recipe-search-form"` per ADR-002).
    - Right results `<section aria-label="Search results" aria-busy={isRouteLoading ? "true" : undefined} className="min-w-0 flex-1 ...">` (completely outside `<form>`):
      - Permanently mounted `role="status"` (`aria-live="polite" aria-atomic="true" className="sr-only"`) announcing committed result counts (`"Found N meals..."` or `"No meals found."`, empty on initial default state or when `ErrorBanner` `role="alert"` is shown).
      - Optional partial-degradation `<ErrorBanner>` when `metadataErrorMessage && !errorMessage`.
      - `<ActiveFilters selectedCategories={selectedCategories} selectedAreas={selectedAreas} searchQuery={searchQuery} />` (canonicalised selections only).
      - Mutually exclusive results body:
        - `errorMessage !== null` -> `<ErrorBanner title="Unable to load recipes" message={errorMessage} retryHref={currentUrl} resetHref={hasActiveQuery ? "/" : undefined} />`
        - `meals.length === 0` -> `<EmptyState searchQuery={searchQuery} selectedCategories={selectedCategories} selectedAreas={selectedAreas} hasActiveQuery={hasActiveQuery} />`
        - `meals.length > 0` -> `<h2 className="text-lg font-semibold text-gray-900 mb-4">{resultsSummaryText}</h2>` (`"Found 1 meal"` / `"Found N meals"` / `"Found N meals (Page X of Y)"` when `totalPages > 1`) + `<ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">` with `<li><MealCard ... isPriority={index < 3} returnPath={currentUrl} /></li>` + `<Pagination ... />`.

### 6. Upgrade Component Tests & Add Route/SSR Tests (per ADR-003)
- **`components/MealCard.test.tsx`:** Verifies link `href` with and without `returnPath`, `<h3>` heading, category/area tags with `border-transparent`, omitting tags wrapper when absent, `thumbnail === null` placeholder fallback, and `isPriority` (`loading="eager"` vs `loading="lazy"`) + `alt=""`.
- **`components/Pagination.test.tsx`:** Verifies returning `null` when `totalPages <= 1`, `"Page X of Y"` text, `<ul>`/`<li>` structure inside `<nav aria-label="Pagination">`, preserved search + multi-select query params and omitted `page=1`, `aria-current="page"`, accessible disabled Previous/Next (`aria-disabled="true"`, contrast classes), and ellipsis behaviour for large page counts.
- **`components/EmptyState.test.tsx`:** Verifies default prompt vs `"No meals found"` for `searchQuery`, `selectedCategories`, `selectedAreas`, and `hasActiveQuery={true}` (unmatched filter params) with progressive reset `<Link href="/">`.
- **`components/ui/ErrorBanner.test.tsx`:** Verifies `role="alert"`, `<h2>` heading, message copy, progressive `"Try again"` `<Link>` calling `router.replace(retryHref)` on normal click whilst preserving modifier-key clicks and valid `href`, and optional `resetHref` link.
- **`tests/pages/index.ssr.test.ts` (`/** @jest-environment node */`):** Tests `getServerSideProps` directly with mocked `@/lib/services/mealdb` and typed mock `GetServerSidePropsContext` + `res.setHeader` assertions covering default homepage, search-only parallel calls, combined search + filters with metadata allowlists, pagination slicing and page clamping/invalid page fallback, unmatched filter params (`hasActiveQuery: true`, `hasRawFilterParams: true`), required metadata failure (verifying `searchAndFilterMeals` is **not** called with an empty allowlist), service upstream failure, partial metadata degradation, tiered `Cache-Control` / `Netlify-CDN-Cache-Control` headers (`s-maxage=3600, stale-while-revalidate=86400` for default unfiltered `/` vs `s-maxage=60, stale-while-revalidate=300` for active search/filter queries vs `Cache-Control: no-store` on errors/degradation), and strict `JSON.stringify` serialisation safety (no `undefined`).
- **`tests/pages/index.test.tsx` (`jsdom`):** Full `<Home {...props} />` RTL integration tests covering default state, paginated results (`<h2>`, `role="status"`, `<ul>`/`<li>` grid, `isPriority` top-3 eager loading, `returnPath`, `Pagination`), single-page results, unmatched filter params (`EmptyState` red banner + `FilterPanel` `"Clear all"` + no `ActiveFilters` pills), upstream `ErrorBanner`, partial metadata degradation, and `RouteLoadingContext.Provider value={true}` setting `aria-busy="true"` on `<section aria-label="Search results">`.

### 7. Carry Out the Deferred Block 5 Visual Review Checkpoint
- Start `npm run dev` and visually inspect the wired homepage across desktop (`lg+`, `>=1024px`) and mobile (`< lg`, including `320px` reflow) in both JS-enabled (checking mobile `<details>` mount-collapse ergonomics, optimistic checkbox toggles, pagination, and loading indicator) and JS-disabled (checking desktop sidebar open immediately, cross-element `"Search"` and `<noscript>` `"Apply Filters"` submission, mobile `<summary>` native toggle, `"Clear all"`, and pagination) modes before moving on to Block 7.

---

## Pitfalls & Guardrails

1. **Never pass empty allowlists on metadata failure:** If `getCategories()` or `getAreas()` fails when the user requested that filter type, surface an upstream error rather than passing `availableCategories: []` / `availableAreas: []` (which would falsely reject valid filters).
2. **Avoid duplicate cold-cache metadata fetches:** Fetch metadata before calling `searchAndFilterMeals` whenever filters are requested (so `ServerCache` is populated once, including Block 3c's `countriesByArea` map), whilst still running all three calls in parallel on search-only requests.
3. **Tier edge caching cleanly and never cache error or degraded responses:** Always emit `Cache-Control: no-store` when any upstream call fails; emit `public, s-maxage=3600, stale-while-revalidate=86400` on healthy unfiltered `/` responses and `public, s-maxage=60, stale-while-revalidate=300` on healthy active search/filter queries (alongside matching `Netlify-CDN-Cache-Control` headers).
4. **Handle unmatched filter params cleanly:** Pass canonicalised `appliedCategories`/`appliedAreas` to `ActiveFilters` (no invalid pills), `hasRawFilterParams` to `FilterPanel` (keeps `"Clear all"` visible), and `hasActiveQuery` to `EmptyState` (shows `"No meals found"` rather than the default homepage prompt).
5. **Split Node SSR and `jsdom` RTL tests under `tests/pages/` (ADR-003):** Keep `getServerSideProps` tests in `tests/pages/index.ssr.test.ts` with `/** @jest-environment node */` and component rendering tests in `tests/pages/index.test.tsx`; never place test files inside `pages/`.
6. **Same-URL retry without ESLint suppressions:** Use `<Link href={retryHref}>` with an `onClick` handler calling `router.replace(retryHref)` (respecting modifier keys) so retries work natively without JS, force `getServerSideProps` re-execution with JS, and satisfy `@next/next/no-html-link-for-pages`.
7. **Heading hierarchy & live-region hygiene:** Preserve one `<h1>` per page, `<h2>` for `FilterPanel` / results summary / `ErrorBanner`, `<h3>` for `MealCard` titles; keep the results `role="status"` container permanently mounted in the DOM and distinct from Block 4's route-loading live region.
8. **Strict JSON serialisation, `interface` rule & UK English:** Emit `null` (never `undefined`) for absent SSR props, use `interface` for all object contracts (`@typescript-eslint/consistent-type-definitions`), and use British (UK) English throughout prose, comments, JSDoc, and tests.

---

## Verification Checklist (Standing Gate)

Run all checks explicitly (Next.js 16 `next build` no longer runs ESLint):
- [ ] `npm run lint` — 0 warnings/errors.
- [ ] `npm run typecheck` (`tsc --noEmit`) — 0 errors.
- [ ] `npm test` — all existing and new Block 6 suites (`MealCard.test.tsx`, `Pagination.test.tsx`, `EmptyState.test.tsx`, `ErrorBanner.test.tsx`, `tests/pages/index.ssr.test.ts`, `tests/pages/index.test.tsx`) pass deterministically.
- [ ] `npm run build` (or `npx next build --webpack` in sandboxed environments) — production build succeeds cleanly.
- [ ] Visual review checkpoint completed on desktop (`lg+`) and mobile (`320px` / `< lg`) with both JS enabled and JS disabled.
- [ ] `git status` — confirms only Block 6 files are added/modified with zero new dependencies.
