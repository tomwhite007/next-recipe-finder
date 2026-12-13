# Recipe Finder — High-Level Assessment Plan

**Target Stack:** Next.js `16.5.1` (Pages Router) · React `19.3.1` · TypeScript `6.0.3` (`strict: true`) · Tailwind CSS `4.3.5` · Jest `30.5.2` + React Testing Library · TheMealDB API  
**Sources:** `README.md`, `REQUIREMENTS.md`, review of public MaPS `maps-apps` conventions, full seed codebase audit, and 2025–2026 wider community best practices.  
**Purpose:** Break the build into small, independently plannable and committable work blocks so every requirement and engineering standard is delivered cleanly without over-engineering.

---

## 1\. Immediate Next Steps & Open Decisions (Now completed)

1. **Live reference app findings (Complete)** (`https://recipe-finder-technical-assessment.netlify.app/`, password-protected):
   - **Default & empty states (Confirmed):** Default homepage with no active `search`, `category`, or `area` query renders `EmptyState` (`"Search for a meal or use filters to discover recipes!"`) rather than an initial meal list. Unmatched/invalid filter params (`?category=yyy&area=xxx`) render a soft red/pink empty banner (`"No meals found. Try adjusting your search or filters."`) with no active filter pills and a `Clear All` button in the sidebar.
   - **`FilterPanel` layout, breakpoints & URL params (Confirmed):** Left sidebar card on desktop (`lg+`) with scrollable checkbox lists for `Category` and `Cuisine / Area`. Multi-select uses repeatable query params (`?category=Beef&category=Chicken&category=Dessert&area=Afghan&area=Australian`), combining OR within each filter type and AND across types; active filters render as blue/green dismissible pills above a `"Found N meals"` header (showing `"Found N meals (Page X of Y)"` when paginated, e.g. `"Found 95 meals (Page 1 of 8)"`, `"Found 128 meals (Page 1 of 11)"`). With JS enabled, checking a filter auto-submits and shows a grey `Clear All` button once a filter is active (no `Apply Filters` button); with JS disabled, a blue `Apply Filters` submit button appears at the bottom of the sidebar and `Clear All` does not show (our implementation should keep `Clear All` as a real `<Link>` so it works without JS too). **Responsive breakpoints** match standard Tailwind breakpoints: `< sm` (<640px) stacks `FilterPanel` full-width above a 1-column meal grid; `sm`–`md` (640–1023px) keeps `FilterPanel` stacked above a 2-column grid; `lg` (1024–1279px) moves `FilterPanel` into the left sidebar beside a 2-column grid; `xl+` (≥1280px) keeps the left sidebar beside a 3-column grid. In the reference app the stacked mobile filter card is not collapsible (pushing results below the fold), so we use an outer `<details open={isLg}>` driven by a `useIsLg()` hook whose SSR default is `true`, paired with a `lg:hidden` `<summary>` and a static `hidden lg:flex` desktop heading (collapsing `<details>` on mobile JS mount below `1024px`). This ensures desktop renders open immediately with JS disabled (avoiding sidebar lockout or repeated snap-shut reloads) while mobile no-JS keeps filters visible and natively collapsible via `<summary>` (retaining a Block 5 visual-review checkpoint for mobile mount-collapse ergonomics).
   - **Search + filters combination (Confirmed — with reference-app quirks to improve on):** Submitting the top search form (`Search` button or Enter) clears active filters (matching starter `SearchBar.tsx`, which lacks hidden filter inputs). Submitting `FilterPanel` while a search term is active preserves both in the URL (`?search=sweet&category=Beef`), **however** the reference app still displays non-Beef meals (`Side`, `Vegetarian`, `Pork`, `Chicken`, `Lamb`, `Dessert` — 11 meals total), meaning it ignores `category` when `search` is present. Our implementation will improve on this by properly intersecting `search` AND selected `category` (OR) AND selected `area` (OR) and preserving active filters across search submissions.
   - **Recipe detail page (`/meals/[id]`) & invalid IDs (Confirmed):** Valid meal (`/meals/53099`) renders a `< Back to search` control above stacked white cards (hero image + title + blue Category & green Area badges; `Ingredients` bulleted list card; remaining sections below). Its `< Back to search` uses `history.back()` (opening `/meals/53334` in a new tab goes back to Chrome's New Tab page rather than `/`); our implementation should improve on this with a real `<Link>` (defaulting to `/` or preserving validated search/filter query params) so it works without JS and never exits the app on direct/new-tab visits. Non-existent numeric ID (`/meals/5309988`) renders an inline `"Meal Not Found"` red-tinted card (`"The meal you're looking for doesn't exist or has been removed."`) with a `"Back to Home"` button. Malformed non-numeric ID (`/meals/5309988xxx`) crashes the reference app with `500 | Internal Server Error` (TheMealDB returns `{ meals: "Invalid ID" }` instead of `null`/array)—our app must validate ID format (`/^\d+$/`) and non-array `meals` payloads so malformed IDs render a clean 404/not-found UI instead of a 500.
2. **Bootstrap and verify the local toolchain (Complete):** Installed dependencies via `npm install` on Node `v26.15.0` / npm `12.0.2` (respecting `.npmrc` `save-exact=true`) and verified baseline `npm test`, `npm run lint`, `npx tsc --noEmit`, and `npm run build` — all passed.
3. **Lock three upfront architecture calls before Block 1:**
   - **Theme strategy (Decided — see `docs/DECISIONS.md` ADR-001):** Standardise on a consistent light-only palette across `pages/index.tsx` and all components (with `color-scheme: light` and `forced-colors` hygiene).
   - **Form topology (Decided — see `docs/DECISIONS.md` ADR-002):** Unified `<form id="recipe-search-form" method="GET" action="/">` in `SearchBar`, with `FilterPanel` controls linked directly via the HTML5 `form="recipe-search-form"` attribute on every `<input type="checkbox">` and `<button type="submit">` (plus `<noscript>` wrapping for `"Apply Filters"`) so results stay outside `<form>`.
   - **Stretch scope cut line (Decided):**
     - **Must-Ship Core:** Blocks 0–7 + Block 7b (comprehensive `README.md` & manual accessibility/no-JS pass).
     - **Stretch Priority 1:** Block 8 — Playwright E2E (`javaScriptEnabled: false`, JS-enabled flow, `@axe-core/playwright`) backed by a lightweight, zero-dependency local `node:http` stub server via `MEALDB_API_BASE_URL`.
     - **Stretch Priority 2:** Live Netlify deployment (Netlify Blobs backing store for `ServerCache` + `netlify.toml` + security headers/CSP + live URL in `README.md`).
     - **Stretch Priority 3 (first to cut):** GitHub Actions CI (`.github/workflows/ci.yml`).

---

## 2\. Seed Codebase Audit: Concerns & Gotchas

Inspecting every starter file revealed concrete runtime blockers, state bugs, accessibility gaps, and testing caveats:

### Runtime & Config Blockers

- **Missing `images.remotePatterns` (`next.config.ts`):** `components/MealCard.tsx` renders TheMealDB thumbnails via `next/image`, which will throw a runtime hostname error until `www.themealdb.com` is configured in `next.config.ts`. Keep `agentRules: false` intact. **→ Block 0**
- **Leftover boilerplate & missing routes:** `pages/api/hello.ts` is unused scaffold code (replace with `/api/health` or remove). `pages/meals/[id].tsx`, `pages/404.tsx`, and `pages/_error.tsx` do not exist yet. **→ Block 0, Block 4, Block 7**
- **Bleeding-edge pinned dependencies (`package.json`):** `next@16.5.1`, `react@19.3.1`, `typescript@6.0.3`, `eslint@10.16.0`, and `jest@30.5.2` are exact-pinned (`.npmrc` has `save-exact=true`). Check peer-dependency compatibility before adding packages like `zod` or Playwright. **→ Standing Gate (Block 0/1, Block 8)**

### State-Loss & URL Bugs in Provided Components

- **`components/SearchBar.tsx`:** Submits a standalone `<form method="GET" action="/">` containing only `search`, dropping active `category`/`area` parameters. Also initialises `useState(defaultValue)` once—meaning client-side `<Link>` transitions (e.g. clearing filters or navigating back) leave stale text in the input unless keyed (`key={searchQuery}`) or synced. **→ Block 5, Block 6**
- **`components/ActiveFilters.tsx`:** Calls `buildFilterUrl` without passing `searchQuery`, silently wiping the active search term when removing any filter badge. Also lacks a "Clear all" control, and its `aria-label="Remove Beef filter"` diverges from visible text `"Category: Beef"` (a voice-control mismatch). **→ Block 5**
- **`lib/utils.ts`:** `buildFilterUrl({})` currently returns `"/?""` (trailing `?`) and appends `page=1` explicitly when passed `1` instead of omitting redundant default params. **→ Block 1**

### Requirement & Accessibility Gaps in Provided Components

- **`components/FilterPanel.tsx`:** Placeholder stub only; needs Category/Area checkboxes associated with `SearchBar`'s form via `formId` (ADR-002) plus `selectedCategories` and `selectedAreas`. **→ Block 5**
- **`components/Pagination.tsx`:** Missing the explicit `"Page X of Y"` indicator required by Req 4.6; disabled Previous/Next spans use low-contrast `text-gray-400` on `bg-gray-50`; lacks `flex-wrap` for narrow `320px` viewports. **→ Block 6**
- **`components/MealCard.tsx`:** Uses `<h3>` for card titles without an `<h2>` section heading above the grid in `pages/index.tsx` (skipped heading level), and hardcodes `loading="lazy"` on every card (penalises LCP for above-the-fold cards). **→ Block 6**
- **Dark-mode contrast mismatch:** `pages/index.tsx` sets `dark:bg-gray-900 dark:text-white`, while every starter component (`SearchBar`, `MealCard`, `Pagination`, `EmptyState`, `FilterPanel`) is light-only—causing unreadable white-on-light or dark-on-dark contrast under dark OS preferences. **→ Block 0, Block 4**

### TheMealDB API Quirks

- **Incompatible endpoint shapes:** `filter.php?c=...` and `filter.php?a=...` only accept **one** value per request and omit `strCategory` and detail fields (returning `{ idMeal, strMeal, strMealThumb, strArea, strCountry }`, where `strArea` is nullable on newer records), whereas `search.php?s=...` returns up to 25 full 54-key `Meal` objects. **→ Block 1, Block 3, Block 3b, Block 3c**
- **Partial `strArea → strCountry` migration (`list.php?a=list` / `filter.php?a=`):** `list.php?a=list` returns 194 `{ strArea, strCountry }` rows (191 unique `strArea` demonyms due to 3 shared demonyms: `Channel Islander`, `Congolese`, `Dominican`, plus comma-containing names such as `"Antiguan, Barbudan"` and no `"Unknown"`). Live `filter.php?a=` returns `{ meals: null }` for major demonyms (`American`, `French`, `Indian`, `Afghan`, `Belgian`, `Dominican`) whilst succeeding for their `strCountry` values (`United States`, `France`, `India`, `Afghanistan`, `Belgium`, `Dominica`) as well as legacy countries (`Italy`, `United Kingdom`, `Japan`, `Australia`). Preserve canonical demonyms in UI/URLs (Option A) and resolve `strArea → strCountry[]` internally in `mealdb.ts` and `filterMeals`. **→ Block 1, Block 3, Block 3c, Block 5**
- **Combining search + filters efficiently:** **→ Block 1, Block 3, Block 3c**
  - When `search` is present, call `search.php?s=<query>` once and filter the returned `Meal[]` in memory against selected categories (OR) and areas (OR, matching both `strArea` and mapped `strCountry`), intersected (AND)—avoiding N+1 lookups.
  - When filter-only (no `search`), resolve selected areas to mapped `strCountry` targets, fetch each category and area/country target in parallel (`Promise.all`), union within each filter type (OR), intersect across filter types (AND), and deduplicate by `idMeal`. Do **not** trigger N+1 `lookup.php` detail calls on the list page.
- **Payload edge cases:** Every endpoint returns HTTP `200` even for invalid/empty params; TheMealDB returns `{ meals: null }` for no matches, `0`, `-1`, and non-existent numeric IDs, and `{ meals: "Invalid ID" }` for empty or non-numeric lookup IDs—validate `id` format (`/^\d{1,20}$/`) and guard `Array.isArray(data.meals)` so `/meals/[id]` never throws a `500`. `strArea` is genuinely `null` on newer meals (e.g. `53466`), so fall back to `strCountry` in DTO mappers; `strMeal` can contain leading whitespace (`" Bubble & Squeak"` — trim in `sortMealsByName` as well as DTO mappers); dynamic `1..N` `strIngredient*` and `strMeasure*` fields mix `null`, `""`, and `" "` whitespace-only values plus trailing spaces on populated measures; full meals carry 6 extra undocumented keys (retain `strCountry`, strip the other 5 before caching); `strTags` is nullable comma-separated text; `strYoutube` may be `""`, `null`, or non-HTTPS. **→ Block 1, Block 3, Block 3b, Block 3c, Block 6, Block 7**

### Testing Gaps

- **Smoke-only starter tests:** All 6 `components/*.test.tsx` files currently assert only `"should render without crashing"`. **→ Block 5, Block 6**
- **Environment split:** `jest.config.js` sets `testEnvironment: 'jest-environment-jsdom'`. Server cache, API service, and `getServerSideProps` tests should either use `/** @jest-environment node */` or confirm global `fetch`/timer behaviour cleanly in `jsdom`. **→ Block 2, Block 3, Block 6, Block 7**

---

## 3\. Wider Community Best Practices (Beyond MaPS `maps-apps` Conventions)

Patterns from the wider Next.js / Node / React / Accessibility community (2025–2026) complementing the MaPS `maps-apps` engineering baseline:

| Area | Pattern | Action | Target Block |
| --- | --- | --- | --- |
| **Server Caching** | **Bounded LRU eviction** (`max` entry cap) instead of an unbounded `Map`—prevents heap leaks from arbitrary user search strings. | **Adopt in Assessment** | `Block 2` |
| **Server Caching** | **Request coalescing (Singleflight):** Track in-flight `Promise`s by cache key so concurrent cache misses share one upstream fetch (prevents cache stampedes). | **Adopt in Assessment** | `Block 2` |
| **Server Caching** | **In-service Stale-While-Revalidate + Stale-If-Error:** Return stale cached entries immediately on TTL expiry while refreshing in background; fall back to stale data if TheMealDB fails. | **Adopt in Assessment** | `Block 2` |
| **Server Caching** | **Tiered TTLs & explicit invalidation:** Long TTL (e.g. 24h) for slowly changing `categories`/`areas` lists, shorter TTL (e.g. 5m) for `search`/`filter`/`detail`, short or zero negative caching for empty results, and never cache upstream errors; support targeted key/prefix invalidation. | **Adopt in Assessment** | `Block 2 (mechanism), Block 3 (policy)` |
| **HTTP Resilience** | **Hard `AbortSignal.timeout(ms)`** (native in Node 22) on every upstream `fetch` so slow/hanging TheMealDB sockets never stall SSR. | **Adopt in Assessment** | `Block 3` |
| **Domain/API Contracts** | **Discriminated-union Result types** (`{ ok: true, data }` or `{ ok: false, error }`) between service and `getServerSideProps` so the UI cleanly separates "0 meals found" from "network/API error" (Req 7.1). | **Adopt in Assessment** | `Block 3, Block 6, Block 7` |
| **Security & Query Hygiene** | **External URL & query allowlisting:** Restrict `strYoutube` to `https:` + `youtube.com`/`youtu.be` and validate `strMealThumb` URLs; cap filter param array counts/lengths (`MAX_FILTER_VALUES`, `MAX_FILTER_VALUE_LENGTH`) and canonicalise against cached allowlists before upstream fan-out. | **Adopt in Assessment** | `Block 1, Block 3` |
| **Next.js 16** | **`next/image` `preload` prop:** `priority` is deprecated in Next.js 16 in favour of `preload` (use `preload` for LCP detail hero / `loading="eager"` for first-row cards). Be aware of v16 4-hour default image `minimumCacheTTL` and `images.qualities`. | **Adopt in Assessment** | `Block 0, Block 6, Block 7` |
| **Next.js 16** | **Decoupled linting:** `next build` no longer runs ESLint in Next.js 16—always run `npm run lint` and `npx tsc --noEmit` explicitly locally and in CI. | **Adopt in Assessment** | `Standing Gate (All Blocks), Block 9b` |
| **Tailwind v4 / Bundler** | **CSS-first config & Turbopack:** Configure CSS-first tokens and `color-scheme: light` in `styles/globals.css` (`@theme`) per ADR-001 rather than a legacy `tailwind.config.js`, and avoid custom Webpack hooks in `next.config.ts`. | **Adopt in Assessment** | `Block 0` |
| **Semantic HTML & A11y** | **Native `<search>` landmark** wrapping the search form (instead of `<div role="search">`), `<input type="search">`, `<ul>`/`<li>` around card grids and pagination links (announces item counts), `<ol>` for multi-step recipes, `<noscript>` wrapping for no-JS `"Apply Filters"`, and `<details open={isLg}>` (SSR default `true`, `lg:hidden` `<summary>`, collapsing on mobile JS mount; review visually in Block 5). | **Adopt in Assessment** | `Block 5, Block 6, Block 7` |
| **Progressive Loading UX** | **`next/router` event-driven loading state** (`routeChangeStart` / `Complete` / `Error`) with a ~150ms delay threshold (avoids spinner flash on cached clicks), `aria-busy` on the results region, and a permanently mounted `role="status"` live region (Req 3.3). | **Adopt in Assessment** | `Block 4, Block 6` |
| **Inclusive CSS** | **`prefers-reduced-motion` & `forced-colors`:** Respect reduced motion on transitions and add `border border-transparent` on pill badges/tags so Windows High Contrast mode preserves pill boundaries. | **Adopt in Assessment** | `Block 0, Block 4, Block 5, Block 7` |
| **Testing** | **Direct `getServerSideProps` integration tests + boundary HTTP mocking:** Test `getServerSideProps` directly with typed mock contexts (including `res.setHeader` assertions) and pass resolved props into RTL. Use an injected `fetch` or `msw/node` with `onUnhandledRequest: 'error'` (prefer injected `fetch` if MSW + Jest 30 ESM config adds friction). | **Adopt in Assessment** | `Block 3, Block 6, Block 7` |
| **Production Scale** | Distributed cache (Netlify Blobs / Redis) across serverless functions, webhook/on-demand invalidation, `Netlify-CDN-Cache-Control: public, durable, ...` alongside `Cache-Control`, and the serverless in-memory SWR background-refresh caveat (unawaited promises may suspend after response flush). | **Adopt Netlify Blobs in Block 9a; document Redis/webhooks** | `Block 6, Block 7, Block 7b (README.md), Block 9` |

---

## 4\. Chunked Work Blocks (Independently Plannable & Committable)

> **Standing Gate (Every Block):**
> 
> - **Decoupled Next.js 16 checks:** Run `npm run lint`, `npx tsc --noEmit`, `npm test`, and `npm run build` explicitly at the end of every block (`next build` no longer runs ESLint).
> - **Dependency hygiene:** Honour `.npmrc` (`save-exact=true`) and verify peer-dependency compatibility before installing new packages (`zod` in Block 0/1; `@playwright/test` and `@axe-core/playwright` in Block 8; `@netlify/blobs` in Block 9a if deploying to Netlify).

### Block 0 — Recon, Toolchain & Config Baseline

- **Goal:** Verify the live reference UX, install dependencies, fix runtime blockers, and get a clean green baseline (`lint`, `typecheck`, `test`, `build`).
- **Suggested Commit:** `chore: configure next image domains, health route, and baseline scripts`
- **Requirements Covered:** Infrastructure prerequisite for Reqs 3.2, 5.2, General Must Haves.
- **Key Files:** `next.config.ts`, `package.json`, `styles/globals.css`, `pages/api/health.ts` (replacing `pages/api/hello.ts`), `.env.example`.
- **Done When:**
  - Live reference app decisions are documented.
  - `images.remotePatterns` allows `www.themealdb.com` (keeping `agentRules: false` and avoiding custom Webpack hooks in `next.config.ts`).
  - `styles/globals.css` configures `color-scheme: light` (ADR-001), `scroll-padding-top`, `prefers-reduced-motion` baseline, and CSS-first Tailwind v4 tokens (no legacy `tailwind.config.js`).
  - `/api/health` returns `200` (`GET` only, `405` otherwise).
  - `npm run lint`, `npx tsc --noEmit`, `npm test`, and `npm run build` pass.

### Block 1 — Pure Domain Logic, Zod Schemas & URL Utilities

- **Goal:** Build a 100% pure, framework-free domain layer (`Functional Core`) for query parsing, OR/AND set algebra, pagination slicing/clamping, meal DTO mapping, and URL generation.
- **Suggested Commit:** `feat(domain): add query validation, filter algebra, pagination, and meal parsers`
- **Requirements Covered:** Reqs 2.3–2.5, 4.1–4.7, 5.4–5.6, 7.2, General Must Haves (TypeScript).
- **Key Files:** `lib/schemas/query.ts` (Zod or typed schema parser with `MAX_SEARCH_LENGTH = 200`, `MAX_FILTER_VALUES = 50`, `MAX_FILTER_VALUE_LENGTH = 100`), `lib/domain/filters.ts`, `lib/domain/pagination.ts`, `lib/domain/meal.ts` (`parseIngredients`, `parseInstructions`, `parseTags`, `safeYoutubeUrl`, `safeMealThumbUrl`, numeric meal ID validator `/^\d+$/`, minimal card/detail DTOs), `lib/utils.ts` (fix trailing `?` and omit default `page=1`), plus unit tests.
- **Done When:**
  - `parseSearchParams` safely normalises `string | string[] | undefined`, invalid/negative/out-of-range page numbers, whitespace, `MAX_SEARCH_LENGTH = 200`, and filter param caps (`MAX_FILTER_VALUES = 50`, `MAX_FILTER_VALUE_LENGTH = 100`).
  - `buildFilterUrl` omits the trailing `?` on empty params and omits redundant default `page=1`.
  - Pure OR-within-type / AND-across-type filtering and deduplication pass boundary tests.
  - `parseIngredients` handles nulls, empty strings, whitespace, and `1–20` bounds (extended to dynamic `1..N` keys in Block 3b); `parseInstructions` strips standalone `"STEP N"` / `"N."` headers and redundant leading `"1. "` / `"STEP 1: "` prefixes so Block 7 `<ol>` never double-numbers; `sortMealsByName` trims `strMeal` and `filterMeals` matches both `strArea` and `strCountry` (Block 3c); numeric meal ID validator (`/^\d{1,20}$/`), `safeYoutubeUrl`, and `strMealThumb` URL validation reject unsafe/malformed values.
  - Unit tests cover all edge cases with 0 mocks required.

### Block 2 — Server-Side Caching Layer (LRU, TTL, SWR, Singleflight)

- **Goal:** Implement a bounded, observable, deterministic in-memory server cache attached to `globalThis` (survives Next.js dev HMR) with TTL expiry, stale-while-revalidate, request coalescing, and invalidation.
- **Suggested Commit:** `feat(cache): implement bounded LRU/SWR server cache with invalidation`
- **Requirements Covered:** Reqs 6.1–6.3, 8.1 (caching tests).
- **Key Files:** `lib/cache/serverCache.ts`, `lib/cache/serverCache.test.ts`.
- **Done When:**
  - Keeps `lib/cache/serverCache.ts` concise and readable (~120–180 lines) for straightforward architectural walkthroughs.
  - Enforces bounded `maxEntries` (LRU eviction) and per-entry/tiered TTLs.
  - Coalesces concurrent misses for the same key into a single upstream call.
  - Supports SWR / stale-if-error fallback and explicit `invalidate(key)` / `invalidateByPrefix(prefix)` / `clear()`.
  - Unit tests in `lib/cache/serverCache.test.ts` (with `/** @jest-environment node */`) using Jest fake timers verify hits, misses, TTL expiry, LRU eviction, SWR background refresh, singleflight deduplication, and invalidation.

### Block 3 — TheMealDB API Service Layer

- **Goal:** Implement a typed, timeout-guarded server DAL wrapping TheMealDB endpoints using the Block 2 cache and Block 1 domain logic.
- **Suggested Commit:** `feat(api): add resilient cached TheMealDB service with timeouts and error handling`
- **Requirements Covered:** Reqs 1.5, 2.1, 2.3–2.5, 5.1–5.6, 6.1–6.3, 7.1–7.2, 8.1 (API service tests).
- **Key Files:** `lib/services/mealdb.ts`, `lib/services/mealdb.test.ts`.
- **Done When:**
  - Exposes typed functions: `getCategories()`, `getAreas()`, `searchAndFilterMeals(...)`, `getMealById(id)`.
  - Reads `MEALDB_API_BASE_URL` (defaulting to `https://www.themealdb.com/api/json/v1/1`) so Block 8 E2E tests can target a local stub server cleanly without test-only branching in app code.
  - Applies tiered TTL policy (e.g. 24h for `categories`/`areas`, 5m for `search`/`filter`/`detail`), short or zero negative caching for empty results, and never caches upstream errors.
  - Cross-checks `categories` and `areas` case-insensitively against cached `getCategories()` / `getAreas()` allowlists before calling `filter.php`: maps valid values to canonical TheMealDB casing, drops unrecognised values in mixed OR groups (zero wasted HTTP calls or LRU cache pollution), and short-circuits a requested filter group to `[]` when zero values match the allowlist (preserving `hasActiveQuery = true` + `"No meals found"` UX for e.g. `?category=yyy&area=xxx` or `?category=yyy&area=Italian`). Guards against false invalidation if `getCategories()` / `getAreas()` itself fails (surfaced as an upstream error rather than falsely rejecting valid filters).
  - Implements the two-path combination strategy (`search.php` + in-memory filtering when `search` is present; parallel `Promise.all` union/intersect/dedupe when filter-only) with `AbortSignal.timeout` on every `fetch`, `Promise.allSettled` where appropriate, and zero N+1 `lookup.php` calls on list views.
  - Guards `Array.isArray(data.meals)` (handling `{ meals: "Invalid ID" }` cleanly without a `500`) and returns discriminated-union results distinguishing empty results (`meals: null`), invalid IDs, and upstream/network errors.
  - *(Verified & refined in Block 3b / 3c: `z.looseObject` dynamic `1..N` ingredient validation with extra-key stripping, and Option A `strArea → strCountry[]` resolution cached from `list.php?a=list`.)*
  - Uses an injectable `fetch` for clean boundary HTTP mocking in `lib/services/mealdb.test.ts` (running under `/** @jest-environment node */`), covering happy paths, `meals: null`, invalid IDs, timeout/network failures, OR/AND combination logic, and cache reuse.

### Block 4 — Layout Shell, A11y Foundation, Error Pages & Route Loading State

- **Goal:** Establish shared page landmarks, skip link, consistent theme contrast, custom error routes, and progressive route-change loading feedback.
- **Suggested Commit:** `feat(layout): add accessible app shell, error pages, and route loading indicator`
- **Requirements Covered:** Reqs 3.3, 5.7, 7.1, Bonus (a11y, semantic HTML).
- **Key Files:** `pages/_document.tsx`, `pages/_app.tsx`, `components/layout/Layout.tsx`, `components/ui/LoadingIndicator.tsx`, `pages/404.tsx`, `pages/_error.tsx`, tests.
- **Done When:**
  - Root shell provides skip-to-main-content link, `<header>`, `<main id="main-content" tabIndex={-1}>`, `<footer>`, and `scroll-padding-top`.
  - Stray `dark:*` classes are removed from `pages/index.tsx` and light-only contrast mismatch is resolved across all components per ADR-001.
  - `next/router` loading banner/bar triggers after ~150ms delay with `aria-busy`, a permanently mounted `role="status"` live region, and transitions respecting `prefers-reduced-motion`.
  - Clean `404` and `_error` pages render without stack traces.

### Block 5 — Search & Multi-Select Filter UI (`FilterPanel`, `SearchBar`, `ActiveFilters`)

- **Goal:** Implement `FilterPanel` and fix state preservation + accessibility across `SearchBar` and `ActiveFilters` so search and multi-select filters work seamlessly with and without JS.
- **Suggested Commit:** `feat(filters): implement progressive FilterPanel and fix SearchBar/ActiveFilters state`
- **Requirements Covered:** Reqs 1.1–1.4, 2.1–2.6, Bonus (a11y, graceful JS enhancement).
- **Key Files:** `components/FilterPanel.tsx`, `components/SearchBar.tsx`, `components/ActiveFilters.tsx`, plus behavioural RTL tests (`*.test.tsx`).
- **Done When:**
  - `SearchBar` uses `<input type="search" maxLength={MAX_SEARCH_LENGTH}>` inside a native `<search>` landmark and resets/syncs cleanly across client-side `<Link>` transitions (`key={searchQuery}` or synced state — no stale input value).
  - `FilterPanel` uses an outer `<details open={isLg}>` driven by `useIsLg()` (`useState(true)` in SSR HTML, collapsing on mobile JS mount `< 1024px`), with `<summary className="lg:hidden">` (`Filters (N active)`) and a static `hidden lg:flex` desktop header—so desktop renders open immediately without JS while mobile no-JS keeps filters natively collapsible via `<summary>`. Category and Area checkboxes sit inside `<fieldset>` + `<legend>` groups (keeping the ~191-item `Cuisine / Area` list inside a bounded scrollable container with smooth keyboard/mobile ergonomics), and **every** `<input type="checkbox">` plus the `<noscript>`-wrapped `"Apply Filters"` `<button type="submit">` explicitly carries `form={formId}` (`"recipe-search-form"`)—working 100% without JS with zero hydration flash/CLS, auto-submitting via `router.push(buildFilterUrl(...), undefined, { scroll: false })` when JS is enabled, and keeping results outside `<form>` while announcing updated counts in the permanently mounted `role="status"` live region. (Verify `<noscript>` markup via SSR/Playwright rather than live `jsdom` DOM.)
  - **Review checkpoint (Block 5):** Visually inspect desktop (`lg+`) and mobile (`< lg`) with both JS enabled (checking mobile mount-collapse feel) and JS disabled before locking permanently.
  - Submitting `SearchBar` preserves active filters; submitting `FilterPanel` preserves `searchQuery` (using repeatable `?area=` params cleanly even for comma-containing area names such as `"Antiguan, Barbudan"`); removing an `ActiveFilters` badge preserves `searchQuery`, renders `Clear All` as a real `<Link>` (works without JS), and applies `border border-transparent` on pill badges for `forced-colors` (Windows High Contrast) hygiene.
  - Uses visible/accessible labels (no voice-control `aria-label` mismatch) and `useId()` where needed; RTL tests assert via `getByRole`/`getByLabelText` on selection, multi-select, badge removal URLs, and state preservation.

### Block 6 — Homepage SSR, Meal Grid, Pagination & Empty/Error States

- **Goal:** Wire `pages/index.tsx` `getServerSideProps` to the service/domain layers and refine `MealCard`, `Pagination`, and `EmptyState`.
- **Suggested Commit:** `feat(home): wire SSR search/filter/pagination and refine MealCard/Pagination`
- **Requirements Covered:** Reqs 1.1–1.5, 2.1–2.6, 3.1–3.4, 4.1–4.7, 7.1, 8.1, General Must Haves.
- **Key Files:** `pages/index.tsx`, `components/MealCard.tsx`, `components/Pagination.tsx`, `components/EmptyState.tsx`, `components/ErrorBanner.tsx` (or inline error state), plus `tests/pages/index.test.tsx` (per ADR-003) & updated component tests.
- **Done When:**
  - `getServerSideProps` validates query params, fetches filter metadata + meals in parallel, paginates strictly to `12` per page (noting `search.php?s=` caps at 25 meals whereas filter-only queries can span 7+ pages, e.g. 81 Chicken meals), clamps/handles invalid pages, sets minimal DTO props (passing only canonicalised valid selections to `ActiveFilters` pills while preserving `hasActiveQuery = true` for unmatched/invalid filter params; `MealCardDto.area` falls back to `strCountry` when `strArea` is `null`, including on filter-only summaries when present), and sets `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` (optionally alongside `Netlify-CDN-Cache-Control: public, durable, s-maxage=60, stale-while-revalidate=300` if deploying to Netlify) on healthy responses.
  - `Pagination` displays `"Page X of Y"`, wraps links in `<ul>`/`<li>`, preserves search + filters, wraps cleanly on `320px` mobile (`flex-wrap`), and fixes disabled Previous/Next WCAG AA contrast (replacing low-contrast `text-gray-400` on `bg-gray-50`).
  - `MealCard` list uses `<ul>`/`<li>` under an `<h2>` results heading with eager/preload handling for top cards and no lazy-load penalty above the fold; results `<section>` exposes `aria-busy` during route transitions.
  - Upstream API failures render a friendly retryable error state without crashing SSR; empty results render `EmptyState`.
  - `EmptyState.test.tsx`, `MealCard.test.tsx`, and `Pagination.test.tsx` are upgraded from smoke-only to behavioural RTL assertions; `tests/pages/index.test.tsx` uses `/** @jest-environment node */` for `getServerSideProps` tests and asserts `res.setHeader` (`Cache-Control`) on healthy responses.

### Block 7 — Recipe Detail Page (`/meals/[id]`)

- **Goal:** Build the SSR recipe detail route displaying full image, metadata, parsed ingredients, step-by-step instructions, tags, YouTube link, back navigation, and invalid-ID handling.
- **Suggested Commit:** `feat(detail): add SSR recipe detail page with ingredients, instructions, and error handling`
- **Requirements Covered:** Reqs 5.1–5.7, 7.1–7.2, 8.1, General Must Haves.
- **Key Files:** `pages/meals/[id].tsx`, `components/MealDetail.tsx` (optional split), `tests/pages/meals/[id].test.tsx` (per ADR-003).
- **Done When:**
  - Validates `params.id` (`/^\d+$/`) and guards non-array `{ meals: "Invalid ID" }` payloads cleanly (no `500`), fetches via cached `getMealById`, passes minimal DTO props, and sets `Cache-Control` (plus optional `Netlify-CDN-Cache-Control` if targeting Netlify) on valid meals.
  - Displays `preload` full-size `next/image`, meal name (`<h1>`), category/area/tag pills with `border border-transparent` (`forced-colors` hygiene; `area` falling back to `strCountry` when `strArea` is `null`), structured dynamic `1..N` ingredients/measurements list (handling empty measures gracefully), formatted instructions (`<ol>` when `instructions.length > 1`, `<p>` when `instructions.length === 1`, safe against double-numbering via Block 1 `parseInstructions`), optional `strTags`, safe validated YouTube link (`rel="noopener noreferrer"`), and back link (preserving search/filter query if passed or returning to `/`).
  - Handles invalid/non-existent meal IDs gracefully (clean `404` or user-friendly not-found state) and network errors cleanly.
  - `tests/pages/meals/[id].test.tsx` uses `/** @jest-environment node */` for `getServerSideProps` tests (including `res.setHeader` `Cache-Control` assertions) + RTL tests covering valid meal, missing optional fields, invalid ID, `{ meals: "Invalid ID" }`, and network error.

### Block 7b — Engineering README & Manual Verification *(Must-Ship Core)*

- **Goal:** Document architecture decisions, caching trade-offs, and production-hardening notes in a crisp, comprehensive `README.md`, and complete manual keyboard/zoom/no-JS checks.
- **Suggested Commit:** `docs: add architecture, caching, and production-hardening README`
- **Requirements Covered:** Submission Guidelines, documentation & verification standards, Bonus (accessibility & progressive enhancement verification).
- **Key Files:** `README.md`.
- **Done When:**
  - `README.md` documents setup, scripts, architecture & ADR summary, live API contract verification & `strArea ↔ strCountry` resilience, caching & invalidation trade-offs, manual vs. automated a11y testing limits, and production-hardening notes (explicitly covering distributed cache via Redis / Netlify Blobs, webhook/on-demand invalidation, `Netlify-CDN-Cache-Control` if targeting Netlify, and the serverless caveat that unawaited in-memory SWR background promises may be suspended once the HTTP response flushes). Keep all internal monorepo/tooling trivia strictly out of submitted code, comments, ADRs, and `README.md`.
  - Manual checks completed: keyboard-only Tab flow, `:focus-visible` rings, `320px` mobile & 200% zoom reflow, and a quick browser JS-disabled walkthrough.

### Block 8 — E2E, No-JS & Automated Accessibility Verification *(Stretch Priority 1 — High ROI)*

- **Goal:** Prove end-to-end behaviour, progressive enhancement with JS disabled (specifically validating ADR-002's `form="recipe-search-form"` cross-element `GET` submission), and WCAG 2.2 AA compliance across desktop and mobile.
- **Suggested Commit:** `test(e2e): add Playwright user flows, no-JS checks, and axe-core audits`
- **Requirements Covered:** Reqs 1.2, 2.2, 4.4, 7.1, 8.1, Bonus (accessibility, progressive enhancement).
- **Key Files:** `playwright.config.ts`, `e2e/mock-mealdb-server.mjs`, `e2e/recipe-finder.spec.ts`.
- **Done When:**
  - `e2e/mock-mealdb-server.mjs` uses Node's built-in `node:http` (zero extra dependencies), mirrors the verified live contract shapes (`{ strArea, strCountry }` on `list.php?a=list`, 5-key `filter.php` summaries, 54-key full meals with mixed `""`/`null`/`" "` slots, HTTP `200` `{"meals":"Invalid ID"}` / `{"meals":null}`), and is wired via `MEALDB_API_BASE_URL` in `playwright.config.ts`'s `webServer` configuration, enabling deterministic offline E2E runs and upstream-error banner tests.
  - Playwright tests pass for search + multi-filter OR/AND + pagination + detail navigation + upstream-error UI.
  - `javaScriptEnabled: false` spec verifies desktop sidebar filters render immediately open in SSR HTML without clicking `<summary>`, tests editing Search + checking Category/Area + submitting from **both** `"Search"` and `<noscript>` `"Apply Filters"` (compensating for `jsdom`'s incomplete cross-element `FormData` support and validating ADR-002's `form="recipe-search-form"` cross-element `GET` submission), checks pagination and detail navigation without JS, and verifies mobile (`320px`) native `<summary>` collapse/expand plus WCAG 1.4.10 Reflow.
  - `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) reports 0 critical/serious violations across homepage, filtered, empty, and detail states in **both JS-enabled and JS-disabled** modes.

### Block 9 — Live Netlify Deployment (with Netlify Blobs Cache) & Optional CI Workflow *(Stretch Priorities 2 & 3)*

- **Goal:** Ship a live Netlify deployment backed by a serverless-safe Netlify Blobs API cache (Stretch Priority 2) and, time permitting, a lightweight CI quality gate (Stretch Priority 3 — first to cut).
- **Suggested Commit:** `feat(ops): add Netlify Blobs cache adapter, Netlify deployment config, and optional CI workflow`
- **Requirements Covered:** Reqs 6.1–6.3 (distributed serverless API caching), Submission Guidelines, deployment & CI readiness.
- **Key Files:** `lib/cache/serverCache.ts` (and/or a Netlify Blobs store adapter + unit tests), `lib/services/mealdb/index.ts` (if cache invalidation becomes `async`), `netlify.toml`, `.github/workflows/ci.yml` (optional), `docs/DECISIONS.md` (update ADR-005 / record Blobs decision), `README.md` (update caching docs and append verified live HTTPS URL).
- **Done When:**
  - **Priority 2 (Live Netlify Deploy & Netlify Blobs API Cache):**
    - `@netlify/blobs` is installed (honouring `.npmrc` `save-exact=true`) and wired behind `lib/cache/` so Netlify serverless functions persist Layer 1 upstream TheMealDB cache entries across cold starts and concurrent instances.
    - Retains `lru-cache` for zero-infrastructure local development (`npm run dev`), Jest unit tests, and offline Playwright E2E runs (and optionally as a fast warm-instance L1 in front of Netlify Blobs L2 so hot reads avoid extra Blob round-trips), selecting the Netlify Blobs store automatically in the Netlify runtime.
    - Stores explicit `expiresAt` timestamps inside serialised Blob envelopes (since Netlify Blobs has no native per-key TTL) so tiered TTLs (`24h` metadata, `5m` queries/details) are enforced on read, updates cache invalidation methods (`invalidate`, `invalidateByPrefix`, `clear`) cleanly for async Blob operations if needed, and covers the adapter with unit tests using an injected mock Blob store.
    - `netlify.toml` pins Node 22 LTS and configures edge security headers / CSP (permitting `https://www.youtube-nocookie.com` in `frame-src` for recipe video embeds), complementing the existing `Netlify-CDN-Cache-Control: public, durable, ...` headers in `lib/http/cacheHeaders.ts`.
    - `docs/DECISIONS.md` and `README.md` reflect the Netlify Blobs cache architecture and include the verified live HTTPS URL.
  - **Priority 3 (GitHub Actions CI — first to cut):** `.github/workflows/ci.yml` runs `lint`, `tsc --noEmit`, `test`, `build`, and Playwright against the deterministic `node:http` stub on Node 22 LTS (ensuring runtime parity with `netlify.toml`, as local dev uses Node `26.15.0` / `@types/node@26.6.11`—avoid Node >22-only APIs throughout implementation).

### Time-Boxing Cut Line

- **Must-Ship Core (Blocks 0–7 + Block 7b):** Fulfils 100% of `REQUIREMENTS.md` functional, caching, error-handling, progressive-enhancement, Jest/RTL testing, manual a11y/no-JS checks, and comprehensive `README.md` criteria.
- **Stretch Priority 1 (Block 8):** Playwright E2E (`javaScriptEnabled: false`, JS-enabled flow, `@axe-core/playwright`) backed by the zero-dependency `node:http` stub server via `MEALDB_API_BASE_URL`.
- **Stretch Priority 2 (Block 9a):** Live Netlify deployment (Netlify Blobs backing store for `ServerCache` + `netlify.toml` + security headers/CSP + live URL added to `README.md`).
- **Stretch Priority 3 (Block 9b — first to cut):** GitHub Actions CI workflow (`.github/workflows/ci.yml`).

---

## 5\. Quick Requirement Traceability

| `REQUIREMENTS.md` Area | Requirements | Work Block(s) |
| --- | --- | --- |
| **1\. Search Functionality** | 1.1–1.5 (HTML GET form, no-JS, progressive enhancement, empty states, SSR results) | Block 1, Block 3, Block 5, Block 6, Block 8 |
| **2\. Filtering System** | 2.1–2.6 (Category & Area, no-JS, multi-select OR-within / AND-across, progressive enhancement) | Block 1, Block 3, Block 5, Block 6, Block 8 |
| **3\. Meal List View** | 3.1–3.4 (Responsive grid, `MealCard` fields, loading states, `EmptyState`) | Block 0, Block 4, Block 6 |
| **4\. Pagination** | 4.1–4.7 (>12 results, 12/page, Prev/Next/numbers, no-JS URL params, state preservation, page count, edge cases) | Block 1, Block 6, Block 8 |
| **5\. Recipe Detail Page** | 5.1–5.7 (`/meals/[id]`, full image, metadata, ingredients/measures, instructions, tags/YouTube, back nav) | Block 1, Block 3, Block 7 |
| **6\. API Caching** | 6.1–6.3 (Caching implementation, invalidation strategies) | Block 2, Block 3, Block 6, Block 7, Block 9 |
| **7\. Error Handling** | 7.1–7.2 (Network errors with friendly UI, invalid meal ID) | Block 3, Block 4, Block 6, Block 7 |
| **8\. Testing** | 8.1 (Components, API service functions, caching) | Block 1, Block 2, Block 3, Block 5, Block 6, Block 7, Block 8 |
| **General Must Haves** | Strict TypeScript, `getServerSideProps` SSR, no-JS progressive enhancement, clean structure | All Blocks (0–9) |
| **Bonus Points** | WCAG 2.2 AA / ARIA / keyboard, graceful JS enhancements, clear comments, clean UI/UX | Block 4, Block 5, Block 6, Block 7, Block 8, Block 9 |
