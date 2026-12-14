# Recipe Finder

A progressively enhanced, server-rendered recipe discovery application built with the Next.js Pages Router and backed by [TheMealDB](https://www.themealdb.com/api.php). Every core user journey—searching, multi-select category and cuisine/area filtering, pagination, recipe detail navigation, and error recovery—works with JavaScript disabled via standard HTML `GET` forms and `getServerSideProps`, whilst JavaScript adds scroll-preserving transitions, optimistic checkbox state, delayed loading feedback, and polite live-region announcements.

- **Specifications & brief:** [REQUIREMENTS.md](./REQUIREMENTS.md) · [ORIGINAL-README.md](./ORIGINAL-README.md)
- **Architecture Decision Records:** [docs/DECISIONS.md](./docs/DECISIONS.md) (ADR-001–ADR-008)
- **Empirical API Contract:** [docs/themealdb-api-contract.md](./docs/themealdb-api-contract.md)
- **Implementation Plan:** [docs/Assessment-Plan.md](./docs/Assessment-Plan.md)
- **Live Deployment:** [https://recipe-finder-tomwhite.netlify.app/](https://recipe-finder-tomwhite.netlify.app/)

---

## Key Engineering Highlights

- **Zero-JS progressive enhancement:** Unified `<form id="recipe-search-form" method="GET" action="/">` using HTML5 `form="recipe-search-form"` association on external checkboxes and a `<noscript>`-wrapped `"Apply Filters"` submit button ([ADR-002](./docs/DECISIONS.md#adr-002-unified-get-form-via-html5-form-attribute)).
- **Resilient TheMealDB integration:** Handles HTTP `200` error envelopes, `strArea → strCountry[]` demonym migration, two-path search/filter composition without N+1 `lookup.php` requests ([ADR-004](./docs/DECISIONS.md#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication)), dynamic `1..N` ingredient parsing, and the `700×700` image ceiling ([ADR-006](./docs/DECISIONS.md#adr-006-side-by-side-11-recipe-detail-header-matching-themealdbs-700700-image-ceiling)).
- **WCAG 2.2 AA accessibility:** Semantic landmarks (`<header>`, `<search>`, `<aside>`, `<main>`, `<section>`, `<footer>`), skip link, `scroll-padding-top: 5rem`, `:focus-visible` outlines, `320px` reflow, `prefers-reduced-motion`, `forced-colors` hygiene, and dual-mode `@axe-core/playwright` audits across 8 routes.
- **Two-tier caching & defensive boundaries:** Bounded `lru-cache` L1 + automatic Netlify Blobs L2 `ServerCache` adapter ([ADR-005](./docs/DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis), [ADR-008](./docs/DECISIONS.md#adr-008-two-level-server-cache-in-memory-l1--netlify-blobs-l2)) paired with tiered `Cache-Control` / `Netlify-CDN-Cache-Control` headers, Zod `safeParse` validation, open-redirect protection (`getSafeReturnPath`), and baseline HTTP + edge CSP security headers in [`next.config.ts`](./next.config.ts) and [`netlify.toml`](./netlify.toml).
- **Strict verification gates:** TypeScript `strict: true` (zero `any`), ESLint, 33 Jest suites (`260` tests, enforced global coverage thresholds), and 33 offline Playwright E2E tests.

---

## Tech Stack & Runtime

| Layer                    | Choice                                              | Pinned Version       |
| ------------------------ | --------------------------------------------------- | -------------------- |
| Framework                | Next.js (Pages Router)                              | `16.5.1`             |
| UI Runtime               | React / React DOM                                   | `19.3.1`             |
| Language                 | TypeScript (`strict: true`)                         | `6.0.3`              |
| Styling                  | Tailwind CSS (CSS-first `@theme`, light-only)       | `4.3.5`              |
| Validation               | Zod                                                 | `4.6.7`              |
| Server Cache             | `lru-cache` (L1) + `@netlify/blobs` (L2 on Netlify) | `11.6.0` / `11.1.13` |
| Unit / Integration Tests | Jest + React Testing Library                        | `30.5.2` / `16.3.3`  |
| E2E & A11y Audits        | Playwright + `@axe-core/playwright`                 | `1.66.0` / `4.14.1`  |
| Node.js Runtime          | Node 22+ LTS ([`.nvmrc`](./.nvmrc) / `engines`)     | `>=22`               |

---

## Getting Started, Configuration & Scripts

### Prerequisites & Local Setup

```bash
nvm use          # Selects Node 22 via .nvmrc (or use any Node >= 22 LTS runtime)
npm install
npm run dev      # Starts http://localhost:3000
```

First-time Playwright setup requires Chromium:

```bash
npx playwright install chromium
```

### Environment Variables

No API key is required. Optional configuration is documented in [`.env.example`](./.env.example):

- `MEALDB_API_BASE_URL` (server-side only): Optional override for the upstream TheMealDB v1 base URL. Defaults to `https://www.themealdb.com/api/json/v1/1`; validated at request time (`http:`/`https:`, no credentials, query string, or hash fragment). Overridden automatically in Playwright E2E runs to target the local deterministic stub server.

### Scripts

Next.js 16 decouples ESLint from `next build`, so linting and typechecking are run explicitly alongside tests and builds:

| Script          | Command                 | Purpose                                                               |
| --------------- | ----------------------- | --------------------------------------------------------------------- |
| `dev`           | `npm run dev`           | Start the local Next.js development server (`http://localhost:3000`). |
| `build`         | `npm run build`         | Compile the production Next.js Pages Router bundle.                   |
| `start`         | `npm start`             | Serve the production build locally.                                   |
| `lint`          | `npm run lint`          | Run ESLint across the repository (`0` errors / `0` warnings).         |
| `typecheck`     | `npm run typecheck`     | Run TypeScript (`tsc --noEmit`) with `strict: true`.                  |
| `test`          | `npm test`              | Run all 33 Jest suites (`jsdom` + `@jest-environment node`).          |
| `test:watch`    | `npm run test:watch`    | Run Jest in interactive watch mode.                                   |
| `test:coverage` | `npm run test:coverage` | Run Jest and enforce global `coverageThreshold` gates.                |
| `test:e2e`      | `npm run test:e2e`      | Build the production app and run all 33 offline Playwright tests.     |
| `test:e2e:run`  | `npm run test:e2e:run`  | Run Playwright against an existing production `.next` build.          |

---

## Architecture & Directory Layout

The codebase separates a pure, framework-free **Functional Core** (`lib/domain/`, `lib/schemas/`, `lib/utils.ts`) from an **Imperative Shell** handling HTTP I/O, caching, and Next.js SSR (`lib/cache/`, `lib/http/`, `lib/services/mealdb/`, `pages/`, `components/`, `hooks/`).

```text
├── .github/workflows/   # Node 22 LTS CI gate (lint, typecheck, coverage, build, Playwright)
├── components/
│   ├── layout/          # App shell (Layout.tsx) & RouteLoadingContext.tsx
│   ├── ui/              # ErrorBanner.tsx, ErrorView.tsx, LoadingIndicator.tsx
│   └── *.tsx(x)         # SearchBar, FilterPanel, ActiveFilters, MealCard, MealDetail, Pagination, EmptyState (+ co-located tests)
├── docs/                # ADRs, API contract log, starter README archive, plans
├── e2e/
│   ├── mock-mealdb/     # Zero-dependency node:http stub server & fixtures
│   └── *.spec.ts        # JS-enabled and javaScriptEnabled: false Playwright + axe specs
├── hooks/               # useIsLg.ts, useRouteLoading.ts (+ co-located tests)
├── lib/
│   ├── cache/           # Bounded lru-cache L1 + Netlify Blobs L2 ServerCache adapter (+ tests)
│   ├── domain/          # Pure meal DTO mapping, filter algebra, pagination, string dedupe (+ tests)
│   ├── http/            # Shared Cache-Control / Netlify-CDN-Cache-Control helpers (+ tests)
│   ├── schemas/         # Zod query-parameter normalisation & bounds (+ tests)
│   ├── services/mealdb/ # client.ts, schemas.ts, index.ts (+ boundary tests)
│   └── utils.ts         # Canonical URL builder, array helper, getSafeReturnPath (+ tests)
├── pages/               # Pages Router routes (index.tsx, meals/[id].tsx, 404.tsx, _app.tsx, _document.tsx, _error.tsx, api/health.ts)
├── styles/              # Tailwind v4 @theme tokens & accessibility base rules (globals.css)
├── tests/               # Top-level route & API handler tests (tests/api/, tests/pages/)
├── types/               # Raw upstream TheMealDB TypeScript interfaces (meal.ts)
└── netlify.toml         # Netlify build (Node 22 LTS) & edge security/CSP headers
```

### Architecture Decision Records

Full context, alternatives, trade-offs, and reversal paths live in [docs/DECISIONS.md](./docs/DECISIONS.md):

| ADR                                                                                                                  | Summary                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [ADR-001](./docs/DECISIONS.md#adr-001-standardise-on-a-light-only-palette)                                           | Standardise on a single light palette (`color-scheme: light`, `forced-colors` hygiene), removing stray `dark:` classes.                                                                    |
| [ADR-002](./docs/DECISIONS.md#adr-002-unified-get-form-via-html5-form-attribute)                                     | Unified `<form id="recipe-search-form" method="GET" action="/">` with `form="recipe-search-form"` directly on every filter checkbox and `<noscript>` submit button.                        |
| [ADR-003](./docs/DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes)       | Co-locate component/library tests alongside source files; keep `pages/` and `pages/api/` tests under `tests/` to avoid Next.js route collisions.                                           |
| [ADR-004](./docs/DECISIONS.md#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication)              | Two-path search/filter composition (`search.php` + in-memory `filterMeals` vs. parallel `filter.php` union/intersection) with scoped `idMeal` deduplication and no N+1 `lookup.php` calls. |
| [ADR-005](./docs/DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis)                | Bounded `lru-cache` adapter (`ServerCache`) attached to `globalThis`, decoupling the service layer so Redis can replace it without touching callers.                                       |
| [ADR-006](./docs/DECISIONS.md#adr-006-side-by-side-11-recipe-detail-header-matching-themealdbs-700700-image-ceiling) | Responsive `1:1` side-by-side detail header (`288×288` on `sm`, `352×352` on `md+`) aligned to TheMealDB's `700×700` image ceiling without upscaling or cropping.                          |
| [ADR-007](./docs/DECISIONS.md#adr-007-colocated-form-state-with-ref-and-formdata-coordination)                       | Colocated draft/optimistic form state coordinated via `searchInputRef` and native `FormData`, avoiding full-page keystroke re-renders.                                                     |
| [ADR-008](./docs/DECISIONS.md#adr-008-two-level-server-cache-in-memory-l1--netlify-blobs-l2)                         | Two-level `ServerCache` pairing local `lru-cache` L1 with an automatic `@netlify/blobs` L2 backing store in Netlify serverless runtimes.                                                   |

---

## Progressive Enhancement & No-JS Form Topology

- **Cross-element unified `GET` form ([ADR-002](./docs/DECISIONS.md#adr-002-unified-get-form-via-html5-form-attribute)):** `SearchBar` renders `<search aria-label="Search meals"><form id="recipe-search-form" method="GET" action="/">`, whilst `FilterPanel` sits in a sibling `<aside aria-label="Filter meals">` landmark and keeps `<section aria-label="Search results">` completely outside `<form>`. Every `<input type="checkbox">` and the `<noscript>`-wrapped `"Apply Filters"` `<button type="submit">` declare `form="recipe-search-form"` directly (because `<fieldset form>` alone does not associate external descendants under the HTML Living Standard). Submitting from either button submits the combined search + category + area state in a single `GET`.
- **SSR-open `<details>` without hydration flash:** `FilterPanel` drives `<details open={isOpen}>` with `useIsLg()` (`useSyncExternalStore` with `getServerSnapshot = () => true`) and `<summary className="lg:hidden">`. Desktop renders open immediately with or without JS; mobile no-JS keeps filters accessible and natively toggleable via `<summary>`, collapsing automatically on mobile JS mount (`< 1024px`).
- **Colocated JS enhancements ([ADR-007](./docs/DECISIONS.md#adr-007-colocated-form-state-with-ref-and-formdata-coordination)):** On checkbox toggle, `FilterPanel` updates optimistic state immediately, reads `searchInputRef?.current?.value ?? searchQuery` inside the event handler, and calls `router.push(url, undefined, { scroll: false })`. `SearchBar` reads checked filters via `new FormData(event.currentTarget)`. Navigation triggers a `150ms`-delayed `LoadingIndicator` (`aria-busy` on `<main>` and `<section aria-label="Search results">`), and a permanently mounted `role="status"` live region announces updated result counts.
- **Progressive navigation links:** `"Clear all"`, `ActiveFilters` remove badges, `Pagination` links, `MealCard` links (`?from=...`), `"Back to search results"`, and error `"Try again"` links all resolve to canonical `GET` URLs via `buildFilterUrl` and `getSafeReturnPath`.

---

## TheMealDB API Contract & Resilience

Live probes against `https://www.themealdb.com/api/json/v1/1` surfaced several undocumented quirks recorded in [docs/themealdb-api-contract.md](./docs/themealdb-api-contract.md) and mitigated at the service and domain boundaries:

- **HTTP `200` error envelopes:** Missing or malformed queries return HTTP `200` with `{"meals": null}` or `{"meals": "Invalid ID"}`. [`parseMealLookupPayload`](./lib/services/mealdb/schemas.ts) and `parseMealsArray` guard `Array.isArray(meals)` explicitly so malformed IDs yield clean `404` responses rather than `500` errors.
- **Partial `strArea → strCountry` migration:** `list.php?a=list` returns demonyms (`American`, `French`, `Indian`, `Belgian`), yet `filter.php?a=<demonym>` returns `{"meals": null}` for migrated cuisines whilst `filter.php?a=<strCountry>` (`United States`, `France`, `India`, `Belgium`) succeeds. `parseAreaMetadataPayload` caches both canonical demonyms and a `strArea → strCountry[]` map; Path 2 resolves demonyms to country targets (unioning multi-country demonyms such as `Channel Islander`), Path 1 matches both `strArea` and `strCountry` in `filterMeals`, and DTO mappers fall back to `strCountry` when `strArea` is `null`.
- **Two-path composition without N+1 calls ([ADR-004](./docs/DECISIONS.md#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication)):** Search + filters issue one `search.php?s=` call (validated with a lean `searchMealSchema`) and filter in memory; filter-only queries fan out parallel `filter.php` requests via `Promise.all` and combine results via `combineFilteredMealLists` (OR within category/area, AND across groups). Unrecognised filter values are dropped against cached allowlists, and zero-match requested groups short-circuit to `[]` without upstream HTTP calls.
- **Dynamic ingredients, whitespace & `700×700` image ceiling:** `parseIngredients` scans dynamic `strIngredient1..N` keys numerically (handling `""`, `null`, and `" "` measures); `sortMealsByName` trims `strMeal` so leading spaces (e.g. `" Bubble & Squeak"`) sort accurately; bare `strMealThumb` URLs (the `700×700` ceiling) pair with the `1:1` `MealDetail` header ([ADR-006](./docs/DECISIONS.md#adr-006-side-by-side-11-recipe-detail-header-matching-themealdbs-700700-image-ceiling)).
- **Instruction normalisation:** `parseInstructions` strips inconsistent upstream step headings—including `STEP N`, `N.` prefixes, and bare standalone numbers without punctuation (such as meal `52996`)—whilst preserving leading ingredient quantities, so `MealDetail` renders clean semantic `<ol>` steps (or `<p>` for single-paragraph recipes).
- **Boundary validation & security:** [`lib/schemas/query.ts`](./lib/schemas/query.ts) enforces `MAX_SEARCH_LENGTH = 200`, `MAX_FILTER_VALUES = 50`, and `MAX_FILTER_VALUE_LENGTH = 100`; [`lib/domain/pagination.ts`](./lib/domain/pagination.ts) slices `DEFAULT_PAGE_SIZE = 12` and clamps out-of-range pages; `parseMealId` restricts IDs to `/^\d{1,20}$/`; `fetchMealDbJson` enforces `AbortSignal.timeout(8_000)` and returns discriminated `ServiceResult<T>` values with PII-safe error logs (`endpoint`, `code`, `status` only); `safeYoutubeUrl`, `safeMealThumbUrl`, and `getSafeReturnPath` allowlist `https:` origins and block open redirects (`//`, `/\`, non-root paths).

---

## Caching & Invalidation Strategy

Caching operates in two complementary layers, keeping upstream data caching separate from HTTP/CDN stale-while-revalidate:

| Layer                              | Module                                                                                                                                                                                               | Configuration & Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Invalidation & Guardrails                                                                                                                                                                                                                                                                                                    |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Layer 1: Upstream Data Cache**   | [`ServerCache`](./lib/cache/serverCache.ts) + [`netlifyBlobsStore`](./lib/cache/netlifyBlobsStore.ts) + [`mealdb` service](./lib/services/mealdb/index.ts)                                           | Bounded `lru-cache` L1 (`DEFAULT_MAX_ENTRIES = 200`) on `globalThis` ([ADR-005](./docs/DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis)), automatically backed by a Netlify Blobs L2 store (`recipe-finder-cache`) in Netlify runtimes ([ADR-008](./docs/DECISIONS.md#adr-008-two-level-server-cache-in-memory-l1--netlify-blobs-l2)). Stores `{ value, expiresAt }` envelopes with `METADATA_TTL_MS = 24h` (`categories`, `areas`) and `QUERY_TTL_MS = 5m` (`search`, `filter`, `detail`); hydrates L1 with remaining TTL on L2 hits and degrades cleanly to L1 if Blobs is unavailable. | `shouldCache` prevents negative caching of empty or `not_found`/`invalid_id` entries; thrown `MealDbRequestError` failures are never cached; async `invalidateMealDbCache(prefix)` and `invalidateMealById(id)` clear L1 and L2 (using percent-encoded prefix keys capped at `512` bytes and `deleteAll()` for full clears). |
| **Layer 2: HTTP & CDN Edge Cache** | [`cacheHeaders.ts`](./lib/http/cacheHeaders.ts) used in [`pages/index.tsx`](./pages/index.tsx), [`pages/meals/[id].tsx`](./pages/meals/%5Bid%5D.tsx), [`pages/api/health.ts`](./pages/api/health.ts) | **Default landing (`/`):** `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400` + matching `Netlify-CDN-Cache-Control: public, durable, ...` + `Netlify-Vary` (`search`, `category`, `area`, `page`, `from`, `__nextDataReq`, `x-nextjs-data`, `accept-encoding`)<br>**Active queries & valid `/meals/[id]`:** `s-maxage=60, stale-while-revalidate=300` + matching `Netlify-CDN-Cache-Control` + `Netlify-Vary`.                                                                                                                                                                                             | **Upstream errors (`503` / partial `200` filter degradation), `404` responses, and `/api/health`:** `Cache-Control: no-store`.                                                                                                                                                                                               |

**Explicit trade-off:** `ServerCache` delegates bounded LRU eviction and TTL expiry directly to `lru-cache` and deliberately omits in-process background SWR promises or singleflight machinery. Offloading `stale-while-revalidate` to HTTP/CDN headers avoids spawning unawaited Node background promises that serverless runtimes can freeze or terminate as soon as an HTTP response flushes.

---

## Testing Strategy & Verification

Tests follow the hybrid placement convention in [ADR-003](./docs/DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes):

- **Unit, component, API & SSR integration (`npm run test:coverage`):** `33` Jest suites (`260` tests) passing against global `coverageThreshold` gates (`98%` statements, `95%` branches, `100%` functions, `98%` lines).
  - Pure domain, cache, HTTP header, API route (`tests/api/`), and `getServerSideProps` (`tests/pages/`) tests run under `@jest-environment node`, with HTTP mocked solely at the service boundary via injectable `fetch`.
  - Component and hook tests run in `jsdom` via React Testing Library (`getByRole`, `getByLabelText`) with a feature-detected `<search>` prototype polyfill in [`jest.setup.js`](./jest.setup.js).
- **Offline End-to-End & Accessibility (`npm run test:e2e`):** `33` Playwright tests across Chromium backed by [`e2e/mock-mealdb/server.mjs`](./e2e/mock-mealdb/server.mjs) (a zero-dependency `node:http` stub simulating migrated demonyms, transient/permanent 500s, leading-whitespace names, and delayed responses):
  - `19` JS-enabled tests covering search, multi-select OR/AND filtering, pagination clamping, recipe detail edge cases, open-redirect sanitisation, transient retry recovery, keyboard skip-link navigation, `150ms` loading feedback, `320px` mobile reflow, and `8` `@axe-core/playwright` audits.
  - `14` `javaScriptEnabled: false` tests verifying open desktop `<details>`, cross-element ADR-002 submissions via both `"Search"` and `<noscript>` `"Apply Filters"`, badge/pagination/back links, `try again` error recovery, `320px` native `<summary>` toggling, and `8` `@axe-core/playwright` audits (with parsed `<noscript>` children unwrapped for DOM inspection).

---

## Accessibility: Automated vs. Manual Verification

Automated `@axe-core/playwright` scans (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) run across 8 routes—default landing, filtered results, unmatched empty state, valid detail, 404 detail, homepage `503` error, detail `503` error, and custom `404`—in both JS-enabled and JS-disabled modes (`16` audits total).

Because automated rule engines cannot evaluate real-world focus ergonomics or motion/contrast media preferences, manual browser verification against the production build (`npm run build && npm start`) covers:

- Full keyboard-only `Tab` traversal (`"Skip to main content"` → `<main id="main-content">`, `SearchBar`, `FilterPanel`, `ActiveFilters`, `MealCard`, `Pagination`, `MealDetail`, `<footer>`) and `:focus-visible` outline visibility with `scroll-padding-top: 5rem` (_Focus Not Obscured_).
- `320px` mobile and `200%` browser zoom reflow (`scrollWidth <= clientWidth`, pill wrapping, and mobile `<details>` ergonomics).
- Live JS-disabled browser walkthrough across search, multi-select filtering, pagination, and detail navigation.
- Emulated `prefers-reduced-motion: reduce` and `forced-colors: active` (`border border-transparent` pill/badge visibility).

### Key Accessibility & Navigation Choices

- **Per-route `<h1>` inside `<main>` with a non-heading `<header>` brand link:** Keeps a single route-specific `<h1>` directly inside the `"Skip to main content"` target across `/`, `/meals/[id]`, `404`, and `_error`, whilst providing a consistent global `banner` home link.
- **Keyboard-first progressive `"Clear all"` links:** Placed at the top of [`FilterPanel`](./components/FilterPanel.tsx) (avoiding ~200 Tab stops through category/cuisine checkboxes) and beside [`ActiveFilters`](./components/ActiveFilters.tsx) pills (accessible when mobile `<details>` is collapsed and efficient for clearing multiple filters), implemented as `GET` `<Link>` elements that preserve active search queries without JavaScript.
- **Stateful back navigation on `/meals/[id]`:** Uses a named `<nav aria-label="Back navigation">` back link (`"Back to search results"` / `"Back to search"`) in [`MealDetail`](./components/MealDetail.tsx) rather than a breadcrumb trail, fitting the flat two-level hierarchy and returning directly to stateful search, filter, and pagination URLs.

---

## Starter Codebase & Integration Findings

Adapting the starter repository and live API integration surfaced several defects, accessibility gaps, and platform constraints that shaped the final implementation:

### Starter Codebase & Component Issues Resolved

| Area                                                                                                                                                                                                                                        | Observed Issue                                                                                                                                                                                                                                                                                                                                                                                 | Resolution                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`next/image` remote host** ([`next.config.ts`](./next.config.ts))                                                                                                                                                                         | Starter `MealCard` rendered TheMealDB thumbnails without `images.remotePatterns`, causing an immediate runtime hostname error.                                                                                                                                                                                                                                                                 | Configured strict `images.remotePatterns` (`https`, `www.themealdb.com`, `/images/**`) whilst preserving `agentRules: false`.                                                                                                                                                                                                                        |
| **Cross-control state loss** ([`SearchBar.tsx`](./components/SearchBar.tsx), [`ActiveFilters.tsx`](./components/ActiveFilters.tsx))                                                                                                         | Starter `SearchBar` submitted a standalone form that dropped active filters and retained stale `useState(defaultValue)` across client `<Link>` transitions; starter `ActiveFilters` omitted `searchQuery` from `buildFilterUrl` (wiping the search query on badge removal) and lacked a `"Clear all"` control.                                                                                 | Unified `GET` form ([ADR-002](./docs/DECISIONS.md#adr-002-unified-get-form-via-html5-form-attribute)) with colocated `FormData`/`searchInputRef` coordination ([ADR-007](./docs/DECISIONS.md#adr-007-colocated-form-state-with-ref-and-formdata-coordination)), `searchQuery` threaded through `ActiveFilters`, and progressive `"Clear all"` links. |
| **URL canonicalisation** ([`lib/utils.ts`](./lib/utils.ts))                                                                                                                                                                                 | Starter `buildFilterUrl({})` returned `"/?"` with a stray trailing `?` and emitted redundant `page=1` query parameters.                                                                                                                                                                                                                                                                        | Normalised empty queries to `"/"` and omitted default `page=1` parameters.                                                                                                                                                                                                                                                                           |
| **Light/dark theme mismatch** ([`pages/index.tsx`](./pages/index.tsx))                                                                                                                                                                      | Starter homepage applied `dark:bg-gray-900 dark:text-white` whilst all starter components were light-only, breaking text contrast under dark OS preferences.                                                                                                                                                                                                                                   | Standardised on a single light palette (`color-scheme: light`, `forced-colors` hygiene) per [ADR-001](./docs/DECISIONS.md#adr-001-standardise-on-a-light-only-palette).                                                                                                                                                                              |
| **Accessibility, semantics & LCP** ([`MealCard.tsx`](./components/MealCard.tsx), [`Pagination.tsx`](./components/Pagination.tsx), [`ActiveFilters.tsx`](./components/ActiveFilters.tsx), [`FilterPanel.tsx`](./components/FilterPanel.tsx)) | Skipped heading level (`<h3>` cards without a parent `<h2>`), hardcoded `loading="lazy"` on every card, missing `"Page X of Y"` indicator, low-contrast disabled pagination controls and missing `flex-wrap` at `320px`, voice-control label mismatch on filter removal links, and HTML5 `form` association required directly on each external checkbox/submit button (not just `<fieldset>`). | Added a visually restrained section `<h2>`, eager loading for above-the-fold first-row cards, `"Page X of Y"` indicator with accessible contrast and `flex-wrap`, aligned accessible names, and direct `form="recipe-search-form"` attributes ([ADR-002](./docs/DECISIONS.md#adr-002-unified-get-form-via-html5-form-attribute)).                                        |
| **Boilerplate & test baseline** (`pages/api/hello.ts`, `components/*.test.tsx`)                                                                                                                                                             | Unused scaffold endpoint and smoke-only component tests (`"should render without crashing"`).                                                                                                                                                                                                                                                                                                  | Replaced boilerplate with `GET`-only [`/api/health`](./pages/api/health.ts) (`Cache-Control: no-store`), behaviour-driven unit/component/SSR/E2E suites, and hybrid test placement under `tests/` for routes ([ADR-003](./docs/DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes)).                       |

### TheMealDB API & Data Quirks

Live probing uncovered several undocumented upstream behaviours—detailed in [TheMealDB API Contract & Resilience](#themealdb-api-contract--resilience) and [docs/themealdb-api-contract.md](./docs/themealdb-api-contract.md)—including HTTP `200` error envelopes (`{"meals": null}` and `{"meals": "Invalid ID"}`), the partial `strArea → strCountry` demonym migration (with multi-country demonyms and nullable `strArea`), single-value `filter.php` summaries vs. 25-item `search.php` records (composed without N+1 `lookup.php` calls), leading whitespace in meal names, mixed empty ingredient/measure representations (`""`, `null`, `" "`), the `700×700` image resolution ceiling, and inconsistent instruction step numbering (including bare standalone numeric lines).

### Next.js 16 & Toolchain Nuances

- **Decoupled linting:** `next build` no longer runs ESLint in Next.js 16, so `npm run lint` and `npm run typecheck` run explicitly alongside tests and builds.
- **Image preloading:** `next/image` deprecates `priority` in Next.js 16 in favour of explicit `loading="eager"`, `fetchPriority="high"`, and `preload`. Under Pages Router with React 19, [`MealDetail`](./components/MealDetail.tsx) intentionally pairs `loading="eager"` with `fetchPriority="high"` rather than `preload`: React 19's `react-dom/server` already hoists a single `<link rel="preload" as="image" ... fetchPriority="high">` during SSR, whereas `next/image`'s `preload` prop renders a duplicate SSR `<link>` via `next/head` and appends a late `<link rel="preload">` inside `useEffect` after the `<img>` has mounted on client-side navigations (triggering Chrome's unused-preload console warning).
- **Exact dependency pinning:** `.npmrc` sets `save-exact=true`, requiring peer-dependency compatibility checks before adding packages such as Zod, Playwright, and `@axe-core/playwright`.
- **Jest environment split & `<search>` polyfill:** `jsdom` lacks `<search>` element prototype support (feature-detected in [`jest.setup.js`](./jest.setup.js)), and server-side SSR, service, cache, and API tests run explicitly under `@jest-environment node`.

---

## Production-Hardening Notes

- **Distributed cache & stampede protection:** Local development, Jest tests, and offline E2E runs use `lru-cache` L1 alone with zero external infrastructure; on Netlify, [`getServerCache`](./lib/cache/serverCache.ts) automatically pairs L1 with [`netlifyBlobsStore`](./lib/cache/netlifyBlobsStore.ts) (`@netlify/blobs`) so cached upstream responses persist across serverless cold starts and concurrent instances ([ADR-008](./docs/DECISIONS.md#adr-008-two-level-server-cache-in-memory-l1--netlify-blobs-l2)). For multi-region/non-Netlify hosting or cross-instance cold-miss locking, swap `CacheBackingStore` for Redis (e.g. Upstash Redis) without modifying [`lib/services/mealdb/`](./lib/services/mealdb/index.ts).
- **On-demand & webhook invalidation:** Expose an authenticated or signed invalidation endpoint that awaits `invalidateMealById` / `invalidateMealDbCache` alongside CDN cache-tag or path purges when upstream recipes update.
- **Edge CSP & CI pipeline:** HTTP security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `X-Frame-Options: DENY`, and `Content-Security-Policy` permitting `https://www.themealdb.com` images and `https://www.youtube-nocookie.com` recipe video embeds) are configured in [`next.config.ts`](./next.config.ts) for SSR routes and paired with [`netlify.toml`](./netlify.toml) (`NODE_VERSION = "22"`, `Strict-Transport-Security`, and static/edge CSP headers), while [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) runs `npm run lint`, `npm run typecheck`, `npm run test:coverage`, `npm run build`, and `npm run test:e2e:run` on Node 22 LTS on every push or pull request to `main`. As a further hardening step, replace `'unsafe-inline'` with per-request nonce-based CSP in Next.js middleware.
