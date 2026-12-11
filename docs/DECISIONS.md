# Architecture & Design Decisions

This log records key architectural decisions, trade-offs, and assumptions made while building the Recipe Finder application.

| ID | Decision | Status |
| --- | --- | --- |
| [ADR-001](#adr-001-standardise-on-a-light-only-palette) | Standardise on a light-only palette | Accepted |
| [ADR-002](#adr-002-unified-get-form-via-html5-form-attribute) | Unified GET form via HTML5 `form` attribute | Accepted |
| [ADR-003](#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes) | Hybrid test placement (co-located modules and top-level `tests/` for routes) | Accepted |
| [ADR-004](#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication) | Two-path search and filter composition with scoped deduplication | Accepted |

---

## ADR-001: Standardise on a Light-Only Palette

- **Status:** Accepted
- **Context:** Starter `pages/index.tsx` included three stray `dark:` classes (`dark:bg-gray-900`, `dark:text-white`, `dark:text-gray-400`) while all five provided starter components (`SearchBar`, `MealCard`, `ActiveFilters`, `Pagination`, `EmptyState`) were light-only, creating broken contrast under dark OS preferences. `REQUIREMENTS.md` prioritises functionality, progressive enhancement, and code quality over multi-theme design.
- **Decision:** Standardise on a single, consistent light palette across all pages and components: remove the stray `dark:` classes in `pages/index.tsx`, set `color-scheme: light` on `:root` in `styles/globals.css` so native form controls and scrollbars match the light surface regardless of OS setting, and include `forced-colors` hygiene (e.g., `border border-transparent` on badges/pills) for Windows High Contrast mode.
- **Alternatives Considered:** Cohesive OS-driven dark mode across all components (`prefers-color-scheme: dark`), or a manual theme toggle.
- **Trade-offs & Consequences:** Halves the WCAG 2.2 AA contrast audit matrix across default, hover, disabled, error, and `:focus-visible` states; avoids manual-toggle FOUC/cookie/inline-script CSP complexity; and fixes a real starter contrast bug without expanding scope.
- **Future Extension (If Adding Dark Mode Later):**
  - Support OS preference only (`prefers-color-scheme`) with no manual toggle so SSR and no-JS rendering remain FOUC-free and CSP-safe.
  - Define semantic colour tokens in `styles/globals.css` (`color-scheme: light dark` with Tailwind v4 `@theme` variables flipping under `@media (prefers-color-scheme: dark)`) rather than scattering `dark:` classes across JSX.
  - Retune tinted surfaces and interactive states (blue/green/red badges, error/empty banners, disabled pagination controls, and focus ring offsets) for WCAG 2.2 AA contrast on dark surfaces.
  - Verify contrast in `@axe-core/playwright` under both `colorScheme: 'light'` and `colorScheme: 'dark'`.

---

## ADR-002: Unified GET Form via HTML5 `form` Attribute

- **Status:** Accepted
- **Context:** Desktop (`lg+`) places `SearchBar` full-width above a two-column layout (`FilterPanel` sidebar beside the results column: `ActiveFilters`, results heading, `MealCard` grid, and `Pagination`). Both search and filtering must work without JavaScript via native HTML `GET` forms while preserving combined search and filter state (`GET /?search=...&category=...&area=...`). Accessibility and user experience (particularly no-JS ergonomics) are prioritised above standalone form-component test encapsulation.
- **Decision:** Use a single unified `<form id="recipe-search-form" method="GET" action="/">` inside `<search aria-label="Search meals">` in `SearchBar`, and associate `FilterPanel`'s controls with that form using the standard HTML5 `form="recipe-search-form"` attribute inside `<aside aria-label="Filter meals">`. Place `form="recipe-search-form"` directly on **every** `<input type="checkbox">` and on the `<button type="submit">` (as well as `<fieldset>` if desired), because under the HTML Living Standard `<fieldset form="...">` alone does not associate descendant controls located outside `<form>`. Wrap the no-JS `"Apply Filters"` submit button in `<noscript>` rather than hiding it via `useState`/`useEffect` so there is no hydration flash or layout shift. Keep the results `<section aria-label="Search results">` completely outside `<form>`. In JS-enabled mode, intercept form submission and checkbox auto-submit via `router.push(buildFilterUrl(...), undefined, { scroll: false })` so empty `search=` parameters are omitted, scroll position stays predictable, and updated counts are announced in a permanently mounted `role="status"` live region; in no-JS mode, `parseSearchParams` safely trims and ignores empty `search=`.
- **Alternatives Considered:**
  - *Separate `<form method="GET">` controls with `<input type="hidden">` fields:* Strong standalone component encapsulation, but introduces a no-JS UX footgun where editing both search and filters before submitting discards edits from the unsubmitted form.
  - *Single wrapper `<form>` around `SearchBar`, `FilterPanel`, and results (`{children}` slot):* Avoids hidden inputs, but traps non-form results, pagination, and buttons inside the rendered `<form>` DOM (accidental `type="submit"` hazard, forbidden nested `<form>` risk, and muddied `<search>` landmark scoping).
  - *Unified `<form className="contents">` inside CSS Grid:* Keeps results outside `<form>`, but `display: contents` on semantic/form wrappers carries historical Safari/VoiceOver Accessibility Object Model (AOM) flattening risks that automated tools such as `axe-core` do not detect.
- **Trade-offs & Consequences:**
  - Delivers single-pass no-JS and JS-enabled UX ("what you see in the controls is what you submit") with zero hidden-input duplication.
  - Preserves crisp semantic landmarks (`<search>`, `<aside aria-label="Filter meals">`, `<section aria-label="Search results">`), 1:1 visual/DOM Tab order, and zero `display: contents` AOM risk.
  - Couples `FilterPanel` to `SearchBar`'s shared `formId` prop; because `jsdom` has incomplete support for `new FormData(form)` collecting external controls via `form="..."` and does not parse `<noscript>` children as live interactive DOM, Jest/RTL unit tests assert `form={formId}` attributes, roles, and labels on `FilterPanel`, while real cross-element form submission (from both `"Search"` and `<noscript>` `"Apply Filters"`, with JS enabled and `javaScriptEnabled: false`) is verified in a real browser / Playwright.
  - Submitting filters with an empty search input in no-JS mode emits `search=` in the query string, which `parseSearchParams` normalises away.
- **Reversal Guide (Converting to Separate Forms + `<input type="hidden">`):**
  The URL contract (`GET /?search=...&category=...&area=...`), `getServerSideProps`, `lib/domain/*`, `lib/cache/*`, `lib/services/mealdb.ts`, `ActiveFilters`, `Pagination`, and `/meals/[id]` remain completely untouched. To reverse this decision:
  1. `components/SearchBar.tsx`: Remove `formId` coupling; accept `selectedCategories?: string[]` and `selectedAreas?: string[]` and render `<input type="hidden" name="category" value={c} />` and `<input type="hidden" name="area" value={a} />` inside `<form method="GET" action="/">` (omitting `page` so searches reset to page 1).
  2. `components/FilterPanel.tsx`: Remove the `formId` prop and `form={formId}` attributes from `<fieldset>`, checkboxes, and the submit button; wrap controls in a local `<form method="GET" action="/">`; accept `searchQuery?: string` and render `{searchQuery ? <input type="hidden" name="search" value={searchQuery} /> : null}`; point JS checkbox auto-submit at the local form / committed `searchQuery`.
  3. `pages/index.tsx`: Remove the shared `formId` constant/prop; pass `selectedCategories` and `selectedAreas` to `<SearchBar>` and `searchQuery` to `<FilterPanel>`.
  4. `components/SearchBar.test.tsx` & `components/FilterPanel.test.tsx`: Replace `form={formId}` attribute assertions with assertions confirming hidden inputs preserve active filters/search and omit `page`.
  5. `docs/DECISIONS.md`: Mark ADR-002 as `Superseded` and log the reversal rationale in a new ADR.

---

## ADR-003: Hybrid Test Placement (Co-Located Modules and Top-Level `tests/` for Routes)

- **Status:** Accepted
- **Context:** The starter repository already co-locates component tests (`components/*.test.tsx`) beside their components. Under Next.js Pages Router's default `pageExtensions` (`ts`, `tsx`, `js`, `jsx`), however, placing `*.test.ts(x)` files inside `pages/` or `pages/api/` causes Next.js to treat them as application or API routes—breaking `next build` or registering test files as production endpoints.
- **Decision:** Adopt a hybrid test layout:
  - **Co-locate unit and component tests** (`*.test.ts` / `*.test.tsx`) alongside source files in non-routed directories (`components/`, `lib/`, `hooks/`, `utils/`).
  - **Never place test files under `pages/`.** Mirror page and API route tests under a top-level `tests/` directory (`tests/api/...` for `pages/api/*` handlers, and `tests/pages/...` for `pages/*` routes and `getServerSideProps` integration tests).
  - **Keep Playwright end-to-end specs in `e2e/`** (separate from Jest unit/integration runs).
  - Rely on Jest's default `**/?(*.)+(spec|test).[jt]s?(x)` matching so `tests/**/*.test.ts(x)` is discovered automatically without extra Jest configuration (adding `e2e/` to Jest's `testPathIgnorePatterns` when Playwright specs are introduced in Block 8).
- **Alternatives Considered:**
  - *Centralised root `__tests__/` for every test:* Idiomatic in Next.js's Jest documentation and avoids route collisions, but requires moving the six provided starter `components/*.test.tsx` files or mixing two conventions for components, and reduces locality when editing domain modules and UI primitives.
  - *Co-located tests inside `pages/` via custom `pageExtensions` (e.g. `['page.tsx', 'api.ts']`):* Keeps all tests adjacent to their source, but requires renaming every route (`index.page.tsx`, `[id].page.tsx`, `health.api.ts`) away from standard Next.js conventions.
- **Trade-offs & Consequences:**
  - Preserves the starter repository's existing co-located `components/*.test.tsx` convention with zero churn.
  - Eliminates Pages Router route-collision risk without non-standard `.page.tsx` filenames.
  - Keeps route tests (`tests/pages/` and `tests/api/`) easy to scan as a single directory tree while keeping unit/component tests right beside the code they cover.

---

## ADR-004: Two-Path Search and Filter Composition with Scoped Deduplication

- **Status:** Accepted
- **Context:** TheMealDB exposes asymmetric list endpoints: `filter.php?c=...` and `filter.php?a=...` only accept a single filter value per request and return minimal `MealSummary` records (omitting `strCategory` and `strArea`), whereas `search.php?s=...` returns full `Meal` records containing both fields. Multi-select OR-within-type / AND-across-type filtering (including combined `search` + `category` + `area` queries) must work efficiently without N+1 `lookup.php` calls, while avoiding unnecessary defensive ceremony on single-response endpoints.
- **Decision:**
  - **Two-path composition:**
    - *Search + optional filters:* Call `search.php?s=<query>` once and filter the returned `Meal[]` in memory via `filterMeals` (OR within `categories`, OR within `areas`, AND across both).
    - *Filter-only (no search):* Fan out in parallel (`Promise.all`) to `filter.php` for each canonicalised category and area, union within each filter type (`unionMealLists`), and intersect across filter types (`intersectMealLists`) via `combineFilteredMealLists`, never issuing N+1 `lookup.php` calls on list pages.
  - **Scoped meal deduplication:**
    - Enforce `idMeal` uniqueness inside private `unionMealLists` and `intersectMealLists` helpers inside `lib/domain/filters.ts` (backing `combineFilteredMealLists`) using `Set<string>` and preserving first-seen order. Even though TheMealDB assigns one `strCategory` and one `strArea` per meal (making distinct `filter.php` responses typically disjoint), uniqueness is part of the mathematical contract of set union/intersection and costs $O(n)$ with minimal code.
    - Keep `unionMealLists` and `intersectMealLists` unexported (leaving `combineFilteredMealLists`, `filterMeals`, and `sortMealsByName` as the module's public exports), do **not** export a standalone `dedupeMealsById` helper, and do **not** run a redundant deduplication pass inside `filterMeals`, trusting `search.php`'s single-query primary-key (`idMeal`) uniqueness.
    - Retain case-insensitive string deduplication for user-supplied query parameters (`lib/schemas/query.ts`) and comma-separated `strTags` (`parseTags`), where duplicates genuinely occur in practice.
- **Alternatives Considered:**
  - *Uniform defensive deduplication everywhere (exporting `dedupeMealsById` and calling it in `filterMeals`):* Expands public API surface and adds defensive ceremony on a path where the upstream primary key already ensures uniqueness.
  - *Plain array concatenation in `unionMealLists` without `idMeal` deduplication:* Breaks standard set-union semantics and risks duplicate React keys or skewed pagination totals if overlapping lists are ever combined.
  - *Hydrating `filter.php` summaries via `lookup.php` to unify both paths:* Introduces severe N+1 latency and upstream rate-limit exposure on list pages.
- **Trade-offs & Consequences:**
  - Avoids N+1 detail fetches on list pages while properly supporting combined `search` + multi-select `category` + `area` queries.
  - Keeps `lib/domain/filters.ts` concise with a smaller public API and a clear boundary between mathematical set invariants (`unionMealLists` / `intersectMealLists`) and simple predicate filtering (`filterMeals`).
  - Assumes TheMealDB's `search.php` continues to return unique `idMeal` entries per query; if an upstream anomaly were ever observed, deduplication can be added at the service boundary in `lib/services/mealdb.ts` without changing the domain contract.
