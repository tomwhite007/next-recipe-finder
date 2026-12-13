# Block 5: Search & Multi-Select Filter UI (`useFilterForm`, `FilterPanel`, `SearchBar`, `ActiveFilters`)

**Source Plan:** `docs/Assessment-Plan.md` (Block 5)  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-001](../DECISIONS.md#adr-001-standardise-on-a-light-only-palette), [ADR-002](../DECISIONS.md#adr-002-unified-get-form-via-html5-form-attribute), [ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes))  
**Requirements Covered:** `REQUIREMENTS.md` 1.1–1.4, 2.1–2.6, 8.1 (component tests), General Must Haves (TypeScript, progressive enhancement, clean structure), Bonus Points (WCAG 2.2 AA accessibility, semantic HTML, graceful JS enhancements)  
**Suggested Commit:** `feat(filters): implement progressive FilterPanel, shared useFilterForm hook, and accessible SearchBar/ActiveFilters`

---

## Goal

Implement the progressive `FilterPanel` component alongside a responsive `useIsLg` hook and a shared `useFilterForm` view-model hook, and update `SearchBar` and `ActiveFilters` so search and multi-select filtering work identically via native HTML5 `GET` forms with JavaScript disabled (ADR-002) and via controlled React state + event-driven `router.push(..., { scroll: false })` navigation with JavaScript enabled.

---

## Already Completed in Previous Blocks

- **`lib/schemas/query.ts`:** Exports `MAX_SEARCH_LENGTH = 200`, `MAX_FILTER_VALUES = 50`, `MAX_FILTER_VALUE_LENGTH = 100`, and `parseSearchParams` (which safely trims and ignores empty `search=` parameters emitted by no-JS submissions).
- **`lib/utils.ts`:** Exports `buildFilterUrl` (omits trailing `?`, omits blank values, emits repeatable `category=`/`area=` parameters safe for comma-containing area names such as `"Antiguan, Barbudan"`, and omits redundant `page=1`) and `removeFromArray`.
- **`lib/services/mealdb.ts`:** Returns canonical sorted `string[]` from `getCategories()` and `getAreas()`, enabling lean DTO props without serialising full upstream `Category`/`Area` objects into `__NEXT_DATA__`.
- **`styles/globals.css`:** Configures `color-scheme: light` (ADR-001), global `:focus-visible` `outline`, `scroll-padding-top`, and `@media (prefers-reduced-motion: reduce)`.
- **`components/ui/LoadingIndicator.tsx` (Block 4):** Provides the permanently mounted route-loading `role="status"` live region activated whenever `router.push` navigates.

---

## Scope & Non-Goals

- **In scope:**
  - Creating `hooks/useIsLg.ts` + co-located `hooks/useIsLg.test.ts` (already covered by `jest.config.js` `collectCoverageFrom`).
  - Creating `hooks/useFilterForm.ts` + co-located `hooks/useFilterForm.test.ts` to manage shared client-side search and filter form state.
  - Updating `components/SearchBar.tsx` + upgrading `components/SearchBar.test.tsx` from smoke test to behavioural RTL tests.
  - Implementing `components/FilterPanel.tsx` (replacing the starter placeholder) + upgrading `components/FilterPanel.test.tsx` with behavioural RTL tests, combined `useFilterForm` integration coverage, and SSR `<noscript>` / `<details open>` markup assertions (`renderToStaticMarkup`).
  - Updating `components/ActiveFilters.tsx` + upgrading `components/ActiveFilters.test.tsx` from smoke test to behavioural RTL tests.
  - Zero new npm dependencies (`@testing-library/user-event` is already installed).
- **Out of scope:**
  - Wiring `pages/index.tsx` `getServerSideProps`, results count `role="status"` live region, `MealCard`, `Pagination`, `EmptyState`, or inline upstream error banners (Block 6).
  - Implementing `/meals/[id]` (Block 7).
  - Playwright E2E and `javaScriptEnabled: false` cross-element browser submission audits (Block 8).

---

## Ordered Implementation Steps

### 1. Create `hooks/useIsLg.ts` (`useSyncExternalStore` responsive breakpoint hook)
- Export `LG_MEDIA_QUERY = "(min-width: 1024px)"` and `useIsLg(): boolean`.
- Implement using `useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)`:
  - `getServerSnapshot` returns `true` so SSR HTML always renders `<details open>` (desktop immediately open without JS; mobile no-JS visible and natively collapsible via `<summary>`).
  - Centralise `matchMedia` feature detection in a private `getMediaQueryList(): MediaQueryList | null` helper checking `typeof globalThis.matchMedia === "function" ? globalThis.matchMedia(LG_MEDIA_QUERY) : null` (protecting default `jsdom` and non-DOM runtimes without redundant `typeof window === "undefined"` SSR checks).
  - `getSnapshot` returns `getMediaQueryList()?.matches ?? true`.
  - `subscribe` exits early with a no-op cleanup when `getMediaQueryList()` returns `null`, otherwise registers a `"change"` listener on the `MediaQueryList` and removes it on unmount.
- Using `useSyncExternalStore` ensures client hydration reconciles cleanly without `useEffect` + `setState` (satisfying `eslint-config-next@16.5.1`'s `react-hooks/set-state-in-effect` rule).

### 2. Create `hooks/useFilterForm.ts` (Shared form view-model hook)
- Export `FilterFormValues`, `UseFilterFormOptions`, `UseFilterFormReturn`, and `useFilterForm`:
  ```ts
  export interface FilterFormValues {
    search: string;
    categories: string[];
    areas: string[];
  }

  export interface UseFilterFormOptions {
    initialSearch?: string;
    initialCategories?: readonly string[];
    initialAreas?: readonly string[];
  }

  export interface UseFilterFormReturn {
    values: FilterFormValues;
    setSearch: (nextSearch: string) => void;
    toggleCategory: (category: string) => void;
    toggleArea: (area: string) => void;
    submitSearch: () => void;
  }
  ```
- Store the whole form (`{ search, categories, areas }`) in a single `useState` initialised from `{ initialSearch, initialCategories, initialAreas }`.
- Re-synchronise `values` whenever committed SSR URL props change (e.g. `"Clear all"`, `ActiveFilters` badge dismissal, or browser back/forward navigation) using React's render-phase previous-props comparison (`committedKey = JSON.stringify([initialSearch, initialCategories, initialAreas])` vs `prevCommittedKey` state) rather than `setState` inside `useEffect`.
- Keep navigation purely event-driven (`navigate(nextValues)` calling `void router.push(buildFilterUrl(...), undefined, { scroll: false })` directly inside `toggleCategory`, `toggleArea`, and `submitSearch`) rather than watching state in `useEffect`, avoiding mount-time navigation and URL re-synchronisation loops.
- `setSearch` updates `values.search` without navigating; `toggleCategory` and `toggleArea` compute immutable updates via `removeFromArray` or array spread, update `values` optimistically (so rapid multi-checkbox clicks accumulate cleanly whilst `getServerSideProps` is in flight), preserve unsaved draft `values.search` without imperative `document.getElementById` DOM queries, and omit `page` so searches and filter changes reset to page 1.

### 3. Update `components/SearchBar.tsx` (Controlled `<search>` + `<form>`, focus hygiene)
- Export `RECIPE_SEARCH_FORM_ID = "recipe-search-form"`.
- Define `export interface SearchBarProps` as a controlled component contract (honouring `typescript-conventions.md` and `@typescript-eslint/consistent-type-definitions`):
  ```ts
  export interface SearchBarProps {
    value: string;
    onChange: (nextValue: string) => void;
    onSubmit: () => void;
    placeholder?: string;
    formId?: string;
  }
  ```
- Remove local `useState`, `useRouter`, and filter props from `SearchBar` so draft search state is owned by `useFilterForm`.
- Wrap `<form id={formId} method="GET" action="/" onSubmit={handleSubmit} className="w-full">` inside a native `<search aria-label="Search meals">` landmark.
- Use `useId()` to pair `<label htmlFor={inputId} className="sr-only">Search for meals</label>` with `<input id={inputId} type="search" name="search" maxLength={MAX_SEARCH_LENGTH} enterKeyHint="search" ... />` (importing `MAX_SEARCH_LENGTH` from `@/lib/schemas/query`).
- Remove `outline-none` from the starter input so the global `:focus-visible` `outline` from `styles/globals.css` remains visible in both standard and `forced-colors` modes; ensure `>= 44px` (`min-h-11`) tap targets, `text-base` (`1rem`), `border-gray-500` input contrast, `border border-transparent` on the `"Search"` submit button, and `flex flex-wrap sm:flex-nowrap gap-2` with `min-w-0 flex-1` for `320px` / 400% zoom reflow.
- In `handleSubmit`, call `event.preventDefault()` and invoke `onSubmit()`.
- Do **not** add `<input type="hidden">` elements (per ADR-002, no-JS collects external `FilterPanel` controls natively via `form={formId}`).

### 4. Implement `components/FilterPanel.tsx` (Controlled progressive `<details>`, external `form={formId}`, `<noscript>` submit)
- Define `export interface FilterPanelProps` as a controlled component accepting lean `categories: readonly string[]`, `areas: readonly string[]`, selected arrays, and `onToggleCategory` / `onToggleArea` event callbacks (removing `useRouter` and any `document.getElementById(formId)` DOM lookup):
  ```ts
  export interface FilterPanelProps {
    categories: readonly string[];
    areas: readonly string[];
    selectedCategories: readonly string[];
    selectedAreas: readonly string[];
    onToggleCategory: (category: string) => void;
    onToggleArea: (area: string) => void;
    searchQuery?: string;
    formId?: string;
    hasRawFilterParams?: boolean;
  }
  ```
  (`hasRawFilterParams` lets Block 6 keep `"Clear all"` visible when the URL carries unmatched/invalid filter params such as `?category=yyy&area=xxx`.)
- Wrap in `<aside aria-label="Filter meals">`.
- Drive `<details open={isOpen} onToggle={handleToggle}>` with `isLg = useIsLg()` and `mobileOpen` local UI disclosure state (`const isOpen = isLg ? true : mobileOpen;`), updating `mobileOpen` in `onToggle` only when `!isLg`. This ensures SSR renders open (`isLg === true`), desktop stays open, mobile collapses cleanly on JS mount (`< 1024px`), and mobile user disclosure state persists across checkbox re-renders.
- Render `<summary className="lg:hidden ...">` displaying `"Filters"` (and `(${activeFilterCount} active)` when `activeFilterCount > 0`) plus an `aria-hidden="true"` chevron indicator (`group-open:rotate-180`, respecting `prefers-reduced-motion`). Never nest interactive `<Link>` or `<button>` controls inside `<summary>`.
- Inside the `<details>` body, render the desktop `<h2 className="hidden lg:block ...">Filters</h2>` alongside a real `<Link href={clearFiltersUrl} scroll={false}>Clear all</Link>` whenever `showClearAll` (`activeFilterCount > 0 || hasRawFilterParams`) is true, where `clearFiltersUrl = buildFilterUrl({ searchQuery })` (clearing filters whilst preserving any active search query, and returning `"/"` when search is empty).
- Render two `<fieldset form={formId}>` + `<legend>` groups (`"Category"` and `"Cuisine / Area"`), each placing checkboxes inside a bounded scrollable container (`max-h-60 overflow-y-auto` — essential for the ~191-item `Cuisine / Area` list) with a graceful muted empty-list fallback if metadata is empty.
- Generate collision-free HTML IDs via `useId()` (`${idPrefix}-category-${index}`, `${idPrefix}-area-${index}`) safe for area names containing spaces or commas (`"Antiguan, Barbudan"`).
- Place `form={formId}` directly on **every** `<input type="checkbox">` (required by the HTML Living Standard and ADR-002 because `<fieldset form>` alone does not associate external descendant controls) and use `min-h-9` touch targets on wrapping `<label>` elements.
- Wire checkbox `onChange` directly to `onToggleCategory(option)` and `onToggleArea(option)`.
- Wrap `<button type="submit" form={formId} ...>Apply Filters</button>` inside `<noscript>` at the bottom of the panel body (zero hydration flash, zero CLS, full no-JS submission).

### 5. Update `components/ActiveFilters.tsx` (Preserve `searchQuery`, `"Clear all"` `<Link>`, WCAG 2.5.3 & `forced-colors`)
- Define `export interface ActiveFiltersProps`:
  ```ts
  export interface ActiveFiltersProps {
    selectedCategories: readonly string[];
    selectedAreas: readonly string[];
    searchQuery?: string;
  }
  ```
- Return `null` when both `selectedCategories` and `selectedAreas` are empty.
- Render inside a semantic `<ul aria-label="Active filters" className="mb-4 flex flex-wrap items-center gap-2">` with `<li>` items for each category pill (`blue`), each area pill (`green`), and a trailing `"Clear all"` `<Link href={buildFilterUrl({ searchQuery })} scroll={false}>Clear all</Link>`.
- Preserve `searchQuery` in every `buildFilterUrl(...)` call (omitting `page` to reset pagination to page 1) and pass `scroll={false}` on `<Link>`s.
- Fix the WCAG 2.5.3 *Label in Name* mismatch by removing the mismatched `aria-label="Remove ${value} filter"` and rendering `<span className="sr-only">Remove </span><span>{label}: {value}</span><span aria-hidden="true">×</span>` so the accessible name (`"Remove Category: Beef"`) contains the exact visible label (`"Category: Beef"`).
- Add `border border-transparent` and `min-h-8` (`>= 24×24px` target) on every badge pill and `"Clear all"` link for `forced-colors` hygiene and WCAG 2.5.8 compliance.

### 6. Write behavioural unit and component tests (co-located per ADR-003)
- **`hooks/useIsLg.test.ts`:**
  - Verifies fallback to `true` when `window.matchMedia` is unavailable.
  - Verifies desktop (`true`) vs mobile (`false`) initial snapshots.
  - Verifies dynamic `"change"` listener updates and listener cleanup on unmount.
  - Verifies SSR `renderToStaticMarkup` defaults to `true` (using `createElement` so the test stays a `.ts` file).
- **`hooks/useFilterForm.test.ts`:**
  - Verifies initialisation from `initialSearch`, `initialCategories`, and `initialAreas`.
  - Verifies `setSearch` updates draft state without navigating and `submitSearch` calls `router.push(..., { scroll: false })` preserving categories/areas whilst stripping blank `search=` and `page`.
  - Verifies `toggleCategory` and `toggleArea` optimistically update `values`, accumulate rapid consecutive toggles before SSR props catch up, preserve unsaved draft `values.search`, and safely encode comma-containing areas (`"Antiguan, Barbudan"`).
  - Verifies render-phase re-synchronisation when committed SSR props change (e.g. `"Clear all"`, badge dismissal, or browser back/forward navigation).
- **`components/SearchBar.test.tsx`:**
  - Verifies `<search aria-label="Search meals">` landmark (asserted via `container.querySelector` because `jsdom` / `aria-query` does not map `<search>` to `role="search"` yet), `<input type="search">` with `name="search"`, `maxLength={MAX_SEARCH_LENGTH}`, `enterKeyHint="search"`, no `outline-none`, and `<form id="recipe-search-form" method="GET" action="/">` without hidden inputs.
  - Verifies typing invokes `onChange` and submitting calls `onSubmit` whilst calling `preventDefault()`.
- **`components/FilterPanel.test.tsx`:**
  - Verifies `<aside>` landmark, `<fieldset>`/`<legend>` groups, `form={formId}` directly on every checkbox, comma-containing area values (`"Antiguan, Barbudan"`), and checkbox clicks invoking `onToggleCategory` / `onToggleArea`.
  - Includes a combined `FilterFormHarness` integration test wiring `SearchBar` + `FilterPanel` via `useFilterForm`, proving draft search text preservation and rapid multi-checkbox accumulation without DOM queries.
  - Verifies `"Clear all"` visibility (including `hasRawFilterParams`) and `href`.
  - Verifies mobile `<details>` collapse on `< 1024px` and persistence of user `<summary>` toggle state across re-renders.
  - Verifies SSR `renderToStaticMarkup` outputs `<details open` and `<noscript><button type="submit" form="recipe-search-form"...>Apply Filters</button></noscript>`.
  - Verifies empty metadata fallback copy when `categories` or `areas` are empty.
- **`components/ActiveFilters.test.tsx`:**
  - Verifies returning `null` when no filters are active.
  - Verifies accessible badge links matching visible text (`"Remove Category: Beef"`, `"Remove Area: Italian"`), `border border-transparent` and `min-h-8` class presence, and preservation of `searchQuery` and remaining filters on every removal `href` (including comma-containing areas).
  - Verifies `"Clear all"` `<Link>` `href` with and without `searchQuery`.

### 7. Visual Review Checkpoint Note
- Record and carry out the Block 5 visual-review checkpoint from `docs/Assessment-Plan.md`: inspect desktop (`lg+`) and mobile (`< lg`) with both JS enabled (verifying mobile mount-collapse ergonomics) and JS disabled (verifying desktop sidebar renders open immediately and mobile `<summary>` collapses/expands natively) as soon as the components are mounted in `pages/index.tsx` at the start of Block 6 before locking the `<details open={isLg}>` pattern permanently.

---

## Pitfalls & Guardrails

1. **Direct `form={formId}` on every external control (ADR-002):** Every `<input type="checkbox">` and the `<noscript>` `<button type="submit">` must carry `form={formId}` directly (`<fieldset form>` alone does not associate descendant controls under the HTML Living Standard).
2. **Shared `useFilterForm` view-model over DOM queries or `useEffect` navigation:** Keep form state in `useFilterForm` and trigger `router.push` directly inside `toggleCategory`, `toggleArea`, and `submitSearch` event callbacks—never read the search input via `document.getElementById`, never watch form state in `useEffect` to navigate (which risks mount-time navigation and URL re-sync loops), and never use `setState` inside `useEffect` (`react-hooks/set-state-in-effect`).
3. **Keep `<summary>` free of nested interactive elements:** Never nest `<Link>` or `<button>` inside `<summary>`.
4. **Preserve `:focus-visible` outlines:** Never keep `outline-none` on `SearchBar`'s input (breaks `:focus-visible` `outline` and `forced-colors`).
5. **Respect `jsdom` limitations in unit tests:** Do not test `<noscript>` interactivity, cross-element `new FormData(form)` collection, or implicit `role="search"` on `<search>` in `jsdom` (use `renderToStaticMarkup` for `<noscript>` markup, attribute assertions for `form={formId}`, and `container.querySelector('search[aria-label="Search meals"]')` for `<search>`, deferring live browser verification and `axe-core` landmark checks to Playwright in Block 8 per ADR-002).
6. **Avoid duplicate hidden inputs or live regions:** Do not add `<input type="hidden">` fields (ADR-002) or duplicate `role="status"` live regions (Block 4 owns route-loading status; Block 6 owns results-count status).
7. **Never drop `searchQuery` in `ActiveFilters`:** Always pass `searchQuery` into `buildFilterUrl` when removing a badge or clicking `"Clear all"`.
8. **Strict TypeScript `interface` rule & UK English:** Use `interface` for all component prop and hook contract types (`@typescript-eslint/consistent-type-definitions`) and British (UK) English across prose, comments, JSDoc, and tests.

---

## Verification Checklist (Standing Gate)

Run all checks explicitly (Next.js 16 `next build` no longer runs ESLint):
- [x] `npm run lint` — 0 warnings/errors (including `react-hooks/set-state-in-effect` and `@typescript-eslint/consistent-type-definitions`).
- [x] `npm run typecheck` (`tsc --noEmit`) — 0 errors (confirming React 19 `<search>` JSX element and strict prop interfaces).
- [x] `npm test` — all 23 suites (158 tests) pass deterministically, covering `useIsLg.test.ts`, `useFilterForm.test.ts`, `SearchBar.test.tsx`, `FilterPanel.test.tsx`, and `ActiveFilters.test.tsx`.
- [x] `npx next build --webpack` — production build succeeds cleanly (run `npm run build` in a non-sandboxed terminal to verify Turbopack outside the sandbox loopback IPC block).
- [x] `git status` — confirms only Block 5 files are added/modified with zero new dependencies.
