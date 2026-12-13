# Code Review — Recipe Finder Technical Assessment

**Scope:** Full review of `recipe-finder-technical-assessment-main` benchmarked against [`REQUIREMENTS.md`](../REQUIREMENTS.md), [`docs/DECISIONS.md`](./DECISIONS.md), [`docs/themealdb-api-contract.md`](./themealdb-api-contract.md), and observable MaPS engineering standards in `maps-apps`.  
**Verification Baseline Observed During Review:** `npm run lint` (0 errors/warnings), `npm run typecheck` (0 errors), and `npm test` / `npm run test:coverage` (29 Jest suites, 219 tests passing in `0.963s`; `99.8%` statements, `99.41%` branches, `100%` functions, `99.79%` lines). *(Note: `npm run build` failed in the sandboxed environment solely due to Turbopack worker loopback TCP `EPERM` on `127.0.0.1`, after TypeScript compilation succeeded.)*

---

## 1. Executive Summary & Scorecard

**Overall Verdict:** Strong, well-engineered technical assessment submission. Core requirements, progressive enhancement without JavaScript, strict TypeScript (`strict: true`, zero `any`), WCAG 2.2 AA semantics, and empirical TheMealDB API contract resilience are all well executed.

The highest-ROI improvements before final submission are:
- [x] 1. **Fixing two subtle correctness/performance defects:** removing the cold-cache `countriesByArea` fallback hazard in [`lib/services/mealdb/`](../lib/services/mealdb/index.ts) and updating the stale `sizes` attribute in [`components/MealCard.tsx`](../components/MealCard.tsx#L102).
- [x] 2. **Trimming over-engineered boilerplate:** deduplicating and modularising [`lib/services/mealdb/`](../lib/services/mealdb/index.ts) (split from `1,047` lines) and [`lib/services/mealdb/index.test.ts`](../lib/services/mealdb/index.test.ts), slimming [`pages/index.tsx`](../pages/index.tsx), and removing dead/speculative branches in [`lib/utils.ts`](../lib/utils.ts#L67-L99) and [`lib/domain/meal.ts`](../lib/domain/meal.ts#L161-L208).
- [x] 3. **Tightening MaPS operational and security parity:** adding baseline HTTP security headers in [`next.config.ts`](../next.config.ts), adding PII-safe structured server error logging, and pinning Node 22 LTS runtime parity.
- [ ] 4. **Completing pre-submission hygiene:** replacing the starter [`README.md`](../README.md), keeping [`docs/Assessment-Plan.md`](./Assessment-Plan.md) and `docs/plans/` cleanly self-contained (with paths updated to `docs/Assessment-Plan.md` and zero `tmp/` references), and cleaning internal `"Block N"` phrasing and stale figures in [`docs/DECISIONS.md`](./DECISIONS.md) and [`docs/themealdb-api-contract.md`](./themealdb-api-contract.md).

| Dimension | Rating | Summary |
| --- | --- | --- |
| **Consistency** | Strong | Clean architecture and ADR discipline; minor drift in UI copy casing, `"Cuisine"` vs `"Area"` labels, `jest.config.js` formatting, and redundant `jest-dom` imports. |
| **Idiomaticness** | Very Strong | Idiomatic Next.js 16 Pages Router, React 19 `useSyncExternalStore`, `preload`, native `<search>`, and render-time prop sync; minor nits on React 19 Context syntax, test-only `isLoadingOverride` prop, and `experimental.agentUpgrade`. |
| **Succinctness** | Good (Hotspots) | Domain layer (`lib/domain/`, `lib/schemas/`) and `ServerCache` are crisp, but `lib/services/mealdb.ts` (`1,047` lines) and `pages/index.tsx` (`410` lines) carry avoidable duplication and parameter threading. |
| **Best Practices** | Very Strong | Dual-mode Playwright/Axe WCAG 2.2 AA audits, open-redirect protection, and strict DTOs; let down slightly by stale `MealCard` `sizes`, missing security headers, and silent upstream failures. |
| **MaPS Alignment** | Very Strong | Mirrors MaPS's real-world values (Pages Router SSR, zero-JS progressive enhancement, `form={formId}`, `<noscript>`, `Netlify-CDN-Cache-Control`, strict TS/Zod) without leaking internal monorepo quirks. |

---

## 2. What the Codebase Gets Right (Keep As-Is)

- **Progressive enhancement & ADR-002 form topology:** Using a single `<form id="recipe-search-form" method="GET" action="/">` in [`components/SearchBar.tsx`](../components/SearchBar.tsx#L67-L101) with `form={formId}` directly on every checkbox and `<noscript>`-wrapped `"Apply Filters"` button in [`components/FilterPanel.tsx`](../components/FilterPanel.tsx#L181-L246) keeps `<section aria-label="Search results">` cleanly outside `<form>`. This avoids accidental submit-button and landmark-scoping hazards seen when results are wrapped inside `<form>`.
- **Idiomatic React 19 & Next.js 16 usage:**
  - [`hooks/useIsLg.ts`](../hooks/useIsLg.ts#L12-L40) uses `useSyncExternalStore` with `getServerSnapshot = () => true`, ensuring `<details>` renders open in SSR HTML (preventing desktop no-JS lockout when `<summary>` has `lg:hidden`) and collapses cleanly on mobile hydration.
  - [`components/MealDetail.tsx`](../components/MealDetail.tsx#L40-L48) uses Next.js 16 `preload` and `fetchPriority="high"` rather than deprecated `priority`.
  - [`pages/_app.tsx`](../pages/_app.tsx) omits `getInitialProps`, preserving Automatic Static Optimization on static routes (`pages/404.tsx`).
  - [`components/SearchBar.tsx`](../components/SearchBar.tsx#L38-L44) and [`components/FilterPanel.tsx`](../components/FilterPanel.tsx#L53-L66) re-synchronise controlled draft/optimistic state during render when committed SSR props change, avoiding `useEffect` cascade renders.
- **Empirical TheMealDB contract resilience:** Verified quirks in [`docs/themealdb-api-contract.md`](./themealdb-api-contract.md) are handled cleanly in [`lib/services/mealdb.ts`](../lib/services/mealdb.ts) and [`lib/domain/meal.ts`](../lib/domain/meal.ts): HTTP `200` `{ meals: null }` / `{ meals: "Invalid ID" }` envelopes, `strArea → strCountry[]` demonym resolution, dynamic `1..N` ingredient parsing, trimmed `strMeal` sorting, the `700×700` `1:1` detail image ceiling ([ADR-006](./DECISIONS.md#adr-006-side-by-side-11-recipe-detail-header-matching-themealdbs-700700-image-ceiling)), and minimal `null`-padded DTOs.
- **Pragmatic caching ([ADR-005](./DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis)):** Delegating bounded LRU eviction (`DEFAULT_MAX_ENTRIES = 200`) and TTL expiry to `lru-cache` behind a narrow `ServerCache` adapter in [`lib/cache/serverCache.ts`](../lib/cache/serverCache.ts) while offloading `stale-while-revalidate` to `Cache-Control` and `Netlify-CDN-Cache-Control` avoids fragile in-process background-promise machinery.
- **Testing & dual-mode accessibility verification:** Hybrid test placement (`tests/pages/`, `tests/api/`, co-located units) prevents Pages Router route collisions; E2E uses a zero-dependency `node:http` stub ([`e2e/mock-mealdb/server.mjs`](../e2e/mock-mealdb/server.mjs)) and runs `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) across 8 routes in both JS-enabled and JS-disabled modes ([`e2e/recipe-finder.spec.ts`](../e2e/recipe-finder.spec.ts), [`e2e/recipe-finder.no-js.spec.ts`](../e2e/recipe-finder.no-js.spec.ts)).
- **Strict TypeScript & UK English discipline:** Zero `any`, `@typescript-eslint/consistent-type-definitions` enforcing `interface` vs `type` in [`eslint.config.mjs`](../eslint.config.mjs#L11), and consistent British (UK) English spelling across source code and ADRs.

---

## 3. Prioritised Findings & Suggested Improvements

### High Priority (Address Before Submission)

#### H1 — Silent `countriesByArea` fallback & unnecessary `availableCategories`/`availableAreas` threading
- **Tags:** `[Correctness]` `[Succinctness]`
- **Locations:** [`lib/services/mealdb.ts`](../lib/services/mealdb.ts#L735-L791), [`pages/index.tsx`](../pages/index.tsx#L134-L169)
- **Observation / Why it matters:** `pages/index.tsx` fetches `getCategories()` and `getAreas()` first, then passes `availableCategories` and `availableAreas` into `searchAndFilterMeals`. Inside `resolveCanonicalFilters`, passing `availableAreas` sets `needAreas = false`, skipping `getAreaMetadata()` and instead peeking directly at `cache.get<AreaMetadata>(CACHE_KEY_PREFIXES.areas)?.countriesByArea ?? {}`. If that cache entry was evicted under LRU load, expired between calls, or a caller passes `availableAreas` on a cold cache, `countriesByArea` silently falls back to `{}`. Migrated demonyms (`Belgian`, `French`, `Indian`, `American`, `Afghan`, `Dominican`) then fail to resolve to `strCountry` and return `0` meals. Because `getCategories()` and `getAreaMetadata()` are already cached for 24 hours (`O(1)` hit), threading `availableCategories`/`availableAreas` saves zero HTTP calls whilst creating complex 3-way branching in `getServerSideProps`.
- [x] **Suggested improvement:** Remove `availableCategories` and `availableAreas` from `SearchAndFilterInput`, and have `resolveCanonicalFilters` always resolve via `getCategories()` / `getAreaMetadata()` when filters are requested. This eliminates the cold-cache bug and substantially simplifies `pages/index.tsx`.

#### H2 — Stale `MealCard` `sizes` attribute after tablet 3-column grid update
- **Tags:** `[Best Practices]` `[Performance]` `[Consistency]`
- **Locations:** [`components/MealCard.tsx`](../components/MealCard.tsx#L102), [`pages/index.tsx`](../pages/index.tsx#L381), [`components/MealCard.test.tsx`](../components/MealCard.test.tsx#L150-L153)
- **Observation / Why it matters:** `pages/index.tsx` renders `grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3` inside a `max-w-7xl` container alongside a `lg:w-64 xl:w-72` sidebar, yet `MealCard.tsx` still declares `sizes="(max-width: 639px) 100vw, (max-width: 1279px) 50vw, 33vw"`. At `md` (`768–1023px`) cards occupy ~`33vw` (not `50vw`), and on wide `xl+` viewports (`1920px–2560px`) cards are capped at ~`300px` rather than `33vw`, causing `<Image>` to request oversized candidates.
- [x] **Suggested improvement:** Update `sizes` on `MealCard` to match the real layout breakpoints and `max-w-7xl` ceiling (e.g. `"(max-width: 639px) 100vw, (max-width: 767px) 50vw, (max-width: 1023px) 33vw, (max-width: 1279px) 38vw, 310px"`), and update the assertion in `components/MealCard.test.tsx`.

#### H3 — Pre-submission documentation gaps, plan hygiene, and stale ADR claims
- **Tags:** `[Submission Hygiene]` `[MaPS Alignment]`
- **Locations:** [`README.md`](../README.md), [`docs/Assessment-Plan.md`](./Assessment-Plan.md), [`docs/DECISIONS.md`](./DECISIONS.md#L64), [`docs/DECISIONS.md`](./DECISIONS.md#L95-L115), [`docs/DECISIONS.md`](./DECISIONS.md#L149), [`docs/themealdb-api-contract.md`](./themealdb-api-contract.md#L60-L62), `docs/plans/`, `.agents/`
- **Observation / Why it matters:**
  1. [`README.md`](../README.md) is still the untouched starter template and does not document the implemented architecture, caching trade-offs, testing, or production-hardening notes.
  2. `Assessment-Plan.md` has been promoted to [`docs/Assessment-Plan.md`](./Assessment-Plan.md) and `docs/plans/block-*.md` are intentionally retained as public checked-in planning records (with paths updated to `docs/Assessment-Plan.md` and zero `tmp/` references), alongside `.agents/rules/`.
  3. Internal work-block labels leak into public architectural docs: [`docs/DECISIONS.md`](./DECISIONS.md#L64) (`Block 8`, `Post-Block 3b/3c`, `Block 3c`, `Blocks 6–7`) and [`docs/themealdb-api-contract.md`](./themealdb-api-contract.md#L60-L62) (`Block 3c — Option A`, `Block 3c`).
  4. Two factual drifts in [`docs/DECISIONS.md`](./DECISIONS.md): line 115 states `lib/cache/serverCache.ts` is `~70–90 lines` (it is `208` lines), and line 149 states `~43 checkboxes` (live TheMealDB serves `14` categories + `191` unique areas = `205` checkboxes).
- [ ] **Suggested improvement:** Write the comprehensive `README.md`, confirm zero `tmp/` references or credentials remain across `docs/Assessment-Plan.md`, `docs/plans/`, and the rest of `docs/`, remove `Block N` / `Option A` phrasing from `docs/DECISIONS.md` and `docs/themealdb-api-contract.md`, and correct the two stale figures in `docs/DECISIONS.md`.

#### H4 — Missing baseline HTTP security headers
- **Tags:** `[Security / Ops]` `[MaPS Alignment]`
- **Locations:** [`next.config.ts`](../next.config.ts#L3-L18)
- **Observation / Why it matters:** MaPS apps consistently ship baseline security headers (`withCSPHeaders` / `netlify.toml`), and public-sector reviews expect defence-in-depth headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, frame protection). Currently neither `next.config.ts` nor a `netlify.toml` sets any response security headers.
- [x] **Suggested improvement:** Add an `async headers()` configuration in `next.config.ts` applying `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and `X-Frame-Options: DENY` across routes (works for both `next start` and Netlify; layer strict CSP/nonces if adding `netlify.toml`).

---

### Medium Priority (High-Value Refactoring & Alignment)

#### M1 — De-monolith and deduplicate `lib/services/mealdb.ts` (1,047 lines) & `mealdb.test.ts` (1,964 lines)
- **Tags:** `[Succinctness]` `[Idiomaticness]`
- **Locations:** [`lib/services/mealdb.ts`](../lib/services/mealdb.ts#L107-L589), [`lib/services/mealdb.ts`](../lib/services/mealdb.ts#L918-L1047), [`lib/schemas/query.ts`](../lib/schemas/query.ts#L28-L63), [`lib/domain/meal.ts`](../lib/domain/meal.ts#L78-L102)
- **Observation / Why it matters:** `lib/services/mealdb.ts` is roughly four times larger than any other source module due to avoidable repetition:
  1. **Five repetitive payload parsers** ([`L279–L490`](../lib/services/mealdb.ts#L279-L490)) repeat the same `extractMealsField → null check → Array.isArray → z.array(schema).safeParse → MealDbRequestError` pattern.
  2. **Case-insensitive trim-and-dedupe loop duplicated four times** across [`query.ts`](../lib/schemas/query.ts#L28-L63), [`meal.ts`](../lib/domain/meal.ts#L78-L102), and [`mealdb.ts`](../lib/services/mealdb.ts#L315-L335) / [`L492–L516`](../lib/services/mealdb.ts#L492-L516).
  3. **Duplicate error handling in `getMealById`** ([`L932–L983`](../lib/services/mealdb.ts#L932-L983)) re-implements `toServiceResult` ([`L571–L589`](../lib/services/mealdb.ts#L571-L589)).
  4. **Verbose per-call `baseUrlSchema`** ([`L185–L231`](../lib/services/mealdb.ts#L185-L231)) runs inside every `fetchMealDbJson` call ([`L604`](../lib/services/mealdb.ts#L604)).
  5. **Top-level convenience exports** ([`L1009–L1047`](../lib/services/mealdb.ts#L1009-L1047)) construct a brand-new service closure (11 inner functions) on every invocation even when `options` is omitted.
  6. **Full `Meal` objects cached for `search.php`:** `search.php` only ever maps to `MealCardDto` (and filters by `strCategory`, `strArea`, `strCountry`), so validating and caching 40 `strIngredient*`/`strMeasure*` slots per meal adds unnecessary memory and schema work.
- **Suggested improvement:**
  - [x] Extract a generic `parseMealsArray<T>(payload, schema, errorLabel)` helper (~100 lines saved) and a shared `dedupeStringsCaseInsensitive` utility.
  - [x] Reuse `toServiceResult` inside `getMealById`, simplify `resolveBaseUrl` to a ~12-line helper (optionally in `lib/env.ts`), and reuse a module-level default service instance when `options === undefined`.
  - [x] Optionally split `lib/services/mealdb/` into `schemas.ts`, `client.ts`, and `index.ts` (using a lean `searchMealSchema` for `search.php`), and parameterise repetitive envelope tests in `mealdb.test.ts` with `it.each`.

#### M2 — Keep `pages/index.tsx` (410 lines) thinner & deduplicate HTTP/CDN cache headers
- **Tags:** `[Succinctness]` `[MaPS Alignment]`
- **Locations:** [`pages/index.tsx`](../pages/index.tsx#L45-L244), [`pages/meals/[id].tsx`](../pages/meals/[id].tsx#L31-L33), [`pages/meals/[id].tsx`](../pages/meals/[id].tsx#L80-L107)
- **Observation / Why it matters:** In `maps-apps`, page files stay lean and declarative (e.g. `travel-insurance-directory/pages/[language]/listings.tsx` is `84` lines). Here, `pages/index.tsx` is `410` lines, duplicates `Cache-Control` and `Netlify-CDN-Cache-Control` strings with `pages/meals/[id].tsx`, and embeds 3-way `getServerSideProps` branching driven by H1's metadata parameter threading.
- [x] **Suggested improvement:** Extract a small `lib/http/cacheHeaders.ts` helper (`setPublicCacheHeaders(res, tier)` / `setNoStoreHeaders(res)`) shared by `pages/index.tsx`, `pages/meals/[id].tsx`, and `pages/api/health.ts`. Once H1 is simplified, `getServerSideProps` becomes a single `Promise.all` with clean linear mapping.

#### M3 — `FilterPanel` optimistic-state edge cases & untested uncheck branch
- **Tags:** `[Correctness]` `[Succinctness]`
- **Locations:** [`components/FilterPanel.tsx`](../components/FilterPanel.tsx#L53-L98), [`components/FilterPanel.test.tsx`](../components/FilterPanel.test.tsx)
- **Observation / Why it matters:**
  1. Jest coverage reports `FilterPanel.tsx` at `91.66%` branch coverage (lines `83–92`) because no unit test verifies **unchecking** an already-selected category or area checkbox.
  2. `handleToggleCategory` and `handleToggleArea` duplicate the exact same array-toggle logic.
  3. If a checkbox toggle navigates via `router.push` and SSR fails (rendering an `ErrorBanner` while `selectedCategories`/`selectedAreas` remain unchanged), `committedKey` stays equal to `prevCommittedKey` — leaving the optimistically toggled checkbox visually out of sync with the URL.
- [ ] **Suggested improvement:** Extract a tiny `toggleSelection(current, value)` helper, add an uncheck test in `FilterPanel.test.tsx`, and reset optimistic state on `routeChangeError` or when an error state returns from SSR.

#### M4 — Simplify unreachable branches in `getSafeReturnPath` & remove unused `/images/` thumbnail path
- **Tags:** `[Succinctness]` `[Best Practices]`
- **Locations:** [`lib/utils.ts`](../lib/utils.ts#L67-L109), [`lib/domain/meal.ts`](../lib/domain/meal.ts#L167-L176)
- **Observation / Why it matters:**
  1. In `lib/utils.ts`, coverage shows lines `86` and `93` are unreachable dead code: once `raw.startsWith("/?")` passes, `new URL(raw, "https://example.invalid")` cannot throw and always yields `origin === "https://example.invalid"` and `pathname === "/"`.
  2. In `lib/domain/meal.ts`, `safeMealThumbUrl` contains a 10-line local `/images/` allowlist branch, yet `public/images/` does not exist (and E2E stubs `**/_next/image*` with full `https://www.themealdb.com/images/...` URLs).
- [x] **Suggested improvement:** In `getSafeReturnPath`, reject `#` fragments (or strip `#...`) and pass `new URLSearchParams(raw.slice(2))` directly into `parseSearchParams`, removing the dummy host and reaching `100%` coverage without dead `catch` blocks. In `safeMealThumbUrl`, remove the unused `/images/` branch so only `https://www.themealdb.com/images/...` is accepted, matching `next.config.ts`.

#### M5 — Align homepage upstream-error HTTP status (`200` vs `503`) & add PII-safe server error logging
- **Tags:** `[Consistency]` `[MaPS Alignment]` `[Security / Ops]`
- **Locations:** [`pages/index.tsx`](../pages/index.tsx#L185-L224), [`pages/meals/[id].tsx`](../pages/meals/[id].tsx#L106-L107), [`lib/services/mealdb.ts`](../lib/services/mealdb.ts#L603-L655)
- **Observation / Why it matters:**
  1. `/meals/[id]` sets `res.statusCode = 503` on upstream failures, whereas `/` leaves `res.statusCode = 200` even when `errorMessage !== null` (full recipe load failure).
  2. Upstream failures in `mealdb.ts` are swallowed into `ServiceResult` with zero server-side logging, unlike `maps-apps` handlers (e.g. `fuel-stations.ts`, `getFirmsPaginated.ts`). In production, operators would have no telemetry on timeouts or `5xx` responses.
- [x] **Suggested improvement:** Either set `res.statusCode = 503` on `/` when `errorMessage !== null` (keeping `200` for partial `metadataErrorMessage` degradation) or explicitly document in `docs/DECISIONS.md` why `/` remains `200` as an interactive shell. Add minimal, PII-safe structured logging (`console.warn`/`console.error` with `{ code, endpoint, status }` — never raw user search terms or secrets).

#### M6 — Remove test-only `isLoadingOverride` prop from `Layout` & review redundant nested `aria-busy`
- **Tags:** `[Idiomaticness]` `[Succinctness]`
- **Locations:** [`components/layout/Layout.tsx`](../components/layout/Layout.tsx#L13), [`components/layout/Layout.tsx`](../components/layout/Layout.tsx#L49), [`components/layout/RouteLoadingContext.tsx`](../components/layout/RouteLoadingContext.tsx), [`pages/index.tsx`](../pages/index.tsx#L246-L262)
- **Observation / Why it matters:** `LayoutProps.isLoadingOverride` exists purely for unit testing (`Layout.test.tsx`), leaking test concerns into production props. Additionally, during slow navigations both `<main aria-busy="true">` and its descendant `<section aria-label="Search results" aria-busy="true">` become busy simultaneously; setting `aria-busy="true"` on `<main>` already covers the main landmark and makes `RouteLoadingContext.tsx` and `SearchResultsSection` redundant unless you intentionally scope `aria-busy` only to results.
- [ ] **Suggested improvement:** Remove `isLoadingOverride` from `LayoutProps` and mock `@/hooks/useRouteLoading` in `Layout.test.tsx` (matching `FilterPanel.test.tsx`). Decide whether `aria-busy` belongs on `<main>` alone (simplifying `RouteLoadingContext.tsx` away) or solely on the results region.

#### M7 — Node 22 LTS runtime parity & `experimental.agentUpgrade` check
- **Tags:** `[MaPS Alignment]` `[Security / Ops]`
- **Locations:** [`next.config.ts`](../next.config.ts#L15-L17), [`package.json`](../package.json)
- **Observation / Why it matters:** `maps-apps` pins Node 22 in `.nvmrc` (matching Netlify's LTS target), whereas this repo has no `.nvmrc` or `"engines"` field and develops on Node 26 / `@types/node@26.6.11`. No Node >22-only runtime APIs were found in source code, which is good, though reviewers running Node 22 LTS will expect explicit parity. Meanwhile `next.config.ts` sets `experimental: { agentUpgrade: false }`, printing an experimental warning on every Next.js CLI run; MaPS's `baseNextConfig.js` only sets `agentRules: false`.
- [x] **Suggested improvement:** Add `.nvmrc` (`22`) or `"engines": { "node": ">=22" }` in `package.json`, run the full check suite on Node 22 LTS, and remove `experimental.agentUpgrade` if unnecessary (or document why it is kept).

---

### Low Priority / Polish

#### L1 — Standardise UI copy casing (GOV.UK sentence case) and `"Cuisine"` vs `"Area"` terminology
- **Tags:** `[Consistency]` `[MaPS Alignment]`
- **Locations:** [`components/FilterPanel.tsx`](../components/FilterPanel.tsx#L171), [`components/FilterPanel.tsx`](../components/FilterPanel.tsx#L187), [`components/ActiveFilters.tsx`](../components/ActiveFilters.tsx#L55), [`components/MealDetail.tsx`](../components/MealDetail.tsx#L23), [`components/MealDetail.tsx`](../components/MealDetail.tsx#L74), [`components/MealDetail.tsx`](../components/MealDetail.tsx#L168), [`components/ui/ErrorView.tsx`](../components/ui/ErrorView.tsx#L29), [`pages/meals/[id].tsx`](../pages/meals/[id].tsx#L139), [`pages/404.tsx`](../pages/404.tsx#L12), [`pages/_error.tsx`](../pages/_error.tsx#L16)
- [ ] **Observation & improvement:** UI copy mixes Title Case (`"Apply Filters"`, `"Back to Home"`, `"Page Not Found"`, `"Meal Not Found"`, `"Video Tutorial"`) with sentence case (`"Clear all"`, `"Try again"`, `"Back to search results"`, `"Unable to load recipes"`), uses three terms for the same filter (`"Cuisine / Area"`, `"Area"`, `"Cuisine"`), alternates `"Back to search"` / `"Back to Home"`, and mixes contractions (`"couldn't"`/`"doesn't"` vs `"We could not"`). Standardising on GOV.UK/MaPS sentence case (`"Apply filters"`, `"Back to home"`, `"Page not found"`, etc.) and a single filter term improves polish.

#### L2 — Formatting, import order & test boilerplate cleanup
- **Tags:** `[Consistency]` `[MaPS Alignment]`
- **Locations:** [`jest.config.js`](../jest.config.js), [`components/`](../components), [`tests/pages/`](../tests/pages)
- **Observation & improvement:**
  - [ ] [`jest.config.js`](../jest.config.js) uses single quotes without semicolons whilst the rest of the repo uses double quotes and semicolons.
  - [ ] Around 14 test files redundantly import `"@testing-library/jest-dom"`, even though [`jest.setup.js`](../jest.setup.js#L2) loads it globally for all Jest suites.
  - [ ] Component tests alternate between relative imports (`./ActiveFilters`, `./EmptyState`) and `@/` alias imports (`@/components/FilterPanel`, `@/components/MealCard`). Pick one consistent convention and consider adding `.prettierrc` / `.editorconfig` (matching MaPS discipline).

#### L3 — Micro-improvements across React 19, Accessibility, Pagination, Instructions, Cache Docs & Coverage
- **Tags:** `[Idiomaticness]` `[Best Practices]` `[Succinctness]`
- **Observations & improvements:**
  - [ ] **React 19 Context syntax:** If `RouteLoadingContext` is retained, render `<RouteLoadingContext value={isLoading}>` rather than `<RouteLoadingContext.Provider>` in [`components/layout/Layout.tsx`](../components/layout/Layout.tsx#L52).
  - [ ] **Unique heading IDs:** Use `useId()` for `aria-labelledby` targets in [`components/MealDetail.tsx`](../components/MealDetail.tsx#L100-L165) and [`components/ui/ErrorView.tsx`](../components/ui/ErrorView.tsx#L33-L42) for consistency with `SearchBar` and `FilterPanel`.
  - [ ] **Duplicated pagination nav buttons:** Unify `PaginationPrevious` and `PaginationNext` in [`components/Pagination.tsx`](../components/Pagination.tsx#L204-L256) into a single parameterised helper, and consider replacing `aria-label` with `.sr-only` text matching [`components/ActiveFilters.tsx`](../components/ActiveFilters.tsx#L97) for strict voice-control parity.
  - [ ] **Repeated identical live announcements:** In [`pages/index.tsx`](../pages/index.tsx#L336-L343), consecutive queries returning identical counts (e.g. two different filters each yielding `"Found 1 meal"`) do not mutate the DOM text and may not re-announce in screen readers (a known issue solved in `maps-apps` via `useLiveAnnouncer` appending `\u2060` on alternating updates).
  - [ ] **`parseInstructions` dash regex:** In [`lib/domain/meal.ts`](../lib/domain/meal.ts#L124), `/^(?:step\s*)?\d+\s*[.):-]\s+/i` would strip `"15 - "` from a line beginning `"15 - 20 minutes simmering..."`. Restrict `-` to explicit `step N -` or require no leading space before `-`.
  - [ ] **ADR-005 & `CacheEntry<T>` clarity:** Clarify in [`docs/DECISIONS.md`](../docs/DECISIONS.md#L102-L120) that in-process singleflight coalescing was intentionally omitted for simplicity (rather than left implicit), and add a one-line comment on `CacheEntry<T>` in [`lib/cache/serverCache.ts`](../lib/cache/serverCache.ts#L35) explaining `lru-cache` v11's `V extends {}` constraint.
  - [ ] **Coverage thresholds:** [`jest.config.js`](../jest.config.js#L28-L35) enforces `98%` statements/lines, `95%` branches, and `100%` functions; slightly relaxing these (e.g. `95%` / `90%`) avoids incentivising brittle coverage-chasing tests on trivial fallback lines.

---

## 4. MaPS (`maps-apps`) Alignment Comparison Matrix

| Practice Area | MaPS Target Standard (`maps-apps`) | Recipe Finder Assessment Status | Notes |
| --- | --- | --- | --- |
| **Router & Route Thinness** | Pages Router only; no `app/` or `_app` `getInitialProps`; thin `pages/*` delegating to `components/` and `lib/`. | **Aligned (needs slimming)** | `_app.tsx` / `_document.tsx` / `_error.tsx` / `404.tsx` are clean; `pages/index.tsx` (`410` lines) can be thinned via H1 & M2. |
| **No-JS Progressive Enhancement** | Unified search+filter form, `form={id}` cross-column association, `<noscript>` submits, `<details open={isLg}>` SSR `true`. | **Exceeds baseline** | Keeps results outside `<form>` while achieving single-pass no-JS submission (`ADR-002`) and clean `useSyncExternalStore` `useIsLg`. |
| **Query & Boundary Validation** | Zod validation + allowlist query sanitisation (`sanitiseQueryParams`) + HPP protection + safe redirects. | **Aligned** | `lib/schemas/query.ts` + allowlist canonicalisation + `getSafeReturnPath` cover all vectors; fix H1 cold-cache fallback. |
| **API Routes & Caching** | Explicit `405` + `Allow`, `/api/health*`, `Netlify-CDN-Cache-Control`, bounded server cache (`cacheConfig.ts`). | **Aligned** | `pages/api/health.ts`, `ServerCache`, and `Cache-Control` + `Netlify-CDN-Cache-Control` match cleanly; extract shared header helper (M2). |
| **Accessibility (WCAG 2.2 AA)** | Skip link, single `<h1>`, `:focus-visible` outlines, `role="status"` live regions, dual-mode `@axe-core/playwright` (`wcag22aa`). | **Exceeds baseline** | Fixes legacy `maps-apps` issues (`outline-none`, `<div>` inside `<ul>`); runs dual-mode `wcag22aa` Playwright audits + `320px` reflow. |
| **Test Placement & Mocking** | Never put `*.test.*` in `pages/`; use `tests/api/` + co-located unit tests; role/label RTL queries; node boundary mocks. | **Aligned** | Matches `travel-insurance-directory` (`tests/pages/`, `tests/api/`, co-located units) with `getByRole`/`getByLabelText`. |
| **Security, Ops & Runtime** | Security/CSP headers, PII-safe logging, Prettier/ESLint hygiene, Node 22 LTS (`.nvmrc`). | **Partial gap** | Add security headers in `next.config.ts` (H4), PII-safe error logs (M5), `.nvmrc` `22` (M7), and comprehensive `README.md` (H3). |

### MaPS Legacy / Monorepo Patterns Rightly Excluded
Reviewers should recognise that omitting these `maps-apps` patterns is **intentional and correct** for a standalone Next.js 16 assessment:
- Internal Nx monorepo plumbing (`@maps-react/*` / `@maps-digital/*` aliases, `nx affected:*`, SonarQube markers, `iframeResizer`).
- Mandatory Welsh (`cy`) `/[language]/` routing and `useTranslation` (English-only brief; bilingual readiness belongs in `README.md` production notes).
- Legacy Webpack/Tailwind v3 CJS configuration (Next.js 16 ESM `next.config.ts`, Turbopack, and CSS-first Tailwind v4 are right here).
- Older `maps-apps` defects intentionally avoided: `*.test.ts` colocated inside `pages/`, `focus:outline-0` / `outline-none` focus styles, `<div>` directly inside `<ul>` in `Pagination`, `any` casts in `Button`, and global `console.error` suppression in `jest.setup.ts`.

---

## 5. Recommended Action Order Before Submission

1. **Quick Wins (~20–30 minutes):**
   - [x] Fix `MealCard` `sizes` + test assertion (**H2**).
   - [x] Add baseline security headers in `next.config.ts` (**H4**).
   - [x] Simplify `getSafeReturnPath` and drop the unused `/images/` branch in `safeMealThumbUrl` (**M4**).
   - [ ] Remove `isLoadingOverride` from `Layout` (**M6**).
   - [x] Add `.nvmrc` (`22`), add `"engines"` in `package.json`, and document why `experimental.agentUpgrade` is kept (**M7**).
   - [ ] Clean up `jest.config.js` formatting + redundant `jest-dom` imports (**L2**).
2. **Targeted Refactors (~45–60 minutes):**
   - [x] Remove `availableCategories`/`availableAreas` threading to fix the cold-cache `countriesByArea` bug (**H1**).
   - [x] Extract `parseMealsArray` + `dedupeStringsCaseInsensitive`, reuse `toServiceResult` in `getMealById`, cache the default service instance, and split `lib/services/mealdb.ts` (**M1**).
   - [x] Extract shared `lib/http/cacheHeaders.ts` and slim `pages/index.tsx` (**M2**).
   - [ ] Add the `FilterPanel` uncheck test, shared toggle helper, and error rollback (**M3**).
   - [x] Align `/` vs `/meals/[id]` error status codes and add PII-safe server error logging (**M5**).
3. **Final Pre-Submission Gate:**
   - [ ] Replace `README.md` with the comprehensive engineering guide, verify zero `tmp/` references or credentials in `docs/Assessment-Plan.md` and `docs/plans/`, and scrub internal `"Block N"` labels and stale figures in `docs/DECISIONS.md` and `docs/themealdb-api-contract.md` (**H3**).
   - [ ] Apply optional copy/a11y polish (**L1**, **L3**).
   - [ ] Run the full verification gate under Node 22 LTS: `npm run lint && npm run typecheck && npm run test:coverage && npm run build && npm run test:e2e`. *(Note: `lint`, `typecheck`, and `test:coverage` verified passing on Node `v22.24.0`; `npm run build` and `npm run test:e2e` still require a non-restricted environment without Turbopack `127.0.0.1` `EPERM`.)*
