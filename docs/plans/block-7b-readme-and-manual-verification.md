# Block 7b: Engineering README, Code Comment Audit, Requirements Checklist, Hygiene & Manual Verification

**Source Plan:** `docs/Assessment-Plan.md` (Block 7b — Must-Ship Core)  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-001](../DECISIONS.md#adr-001-standardise-on-a-light-only-palette), [ADR-002](../DECISIONS.md#adr-002-unified-get-form-via-html5-form-attribute), [ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes), [ADR-004](../DECISIONS.md#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication), [ADR-005](../DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis), [ADR-006](../DECISIONS.md#adr-006-side-by-side-11-recipe-detail-header-matching-themealdbs-700700-image-ceiling), [ADR-007](../DECISIONS.md#adr-007-colocated-form-state-with-ref-and-formdata-coordination))  
**Code Review Items Addressed:** `docs/CODE-REVIEW.md` Item 4 / **H3** (pre-submission documentation hygiene)  
**Requirements Covered:** `REQUIREMENTS.md` 1.1–8.1, General Must Haves, Bonus Points (accessibility, progressive enhancement, and code comments explaining complex logic), and Submission Guidelines  
**Suggested Commit:** `docs: audit code comments, clean ADR labels, add requirements checklist, and write engineering README`

---

## Goal

1. **Audit and align code comments & JSDoc:** Verify all comments across the refactored codebase accurately match current behaviour and clearly explain complex logic (`REQUIREMENTS.md` Bonus Points).
2. **Complete pre-submission documentation hygiene (`docs/CODE-REVIEW.md` H3):** Clean internal `"Block N"` / `"Option A"` phrasing in `docs/DECISIONS.md` and `docs/themealdb-api-contract.md`, correct the two stale figures in `docs/DECISIONS.md` (`lib/cache/serverCache.ts` is `208` lines rather than `~70–90 lines`, and live TheMealDB serves `205` checkboxes = `14` categories + `191` unique areas rather than `~43 checkboxes`), and keep `docs/Assessment-Plan.md` and `docs/plans/` cleanly checked in with zero `tmp/` references or credentials.
3. **Preserve the starter README & deliver a comprehensive, self-contained `README.md`:** Archive the original starter `README.md` to `docs/ORIGINAL-README.md` so the initial assessment brief and submission guidelines remain referenceable, then replace `README.md` with a crisp engineering guide covering setup, scripts, architecture and ADR rationale (ADR-001–ADR-007), empirical TheMealDB API contract resilience (`strArea ↔ strCountry` and the `700×700` image ceiling), two-tier caching and invalidation trade-offs, automated vs. manual accessibility testing boundaries, and concrete production-hardening paths.
4. **Create a clickable requirements traceability checklist (`docs/REQUIREMENTS-CHECKLIST.md`):** Tick off every item in `REQUIREMENTS.md` (`1.1–8.1`, General Must Haves, Bonus Points, and Submission Guidelines) with relative Markdown links (`../path/to/file.ts#L...`) and symbol names pointing to the exact implementation and test locations (primarily as a personal verification reference, kept clean and self-contained).
5. **Complete and record a manual verification pass:** Execute a structured manual check against the production build (`npm run build && npm start`) covering keyboard-only `Tab` order and `:focus-visible`, `320px` mobile and `200%`–`400%` zoom reflow, a browser JavaScript-disabled walkthrough, `prefers-reduced-motion` and `forced-colors` hygiene, and a live TheMealDB smoke check.

---

## Already Completed in Previous Blocks

- **Blocks 0–7 (Core Application):** Next.js `16.5.1` (Pages Router), React `19.3.1`, TypeScript `6.0.3` (`strict: true`), and Tailwind CSS `4.3.5` (light-only palette in `styles/globals.css` per ADR-001); pure domain and Zod `4.6.7` validation (`lib/domain/`, `lib/schemas/query.ts`, `lib/utils.ts`); bounded `lru-cache` (`11.6.0`) `ServerCache` adapter (`lib/cache/serverCache.ts`, `DEFAULT_MAX_ENTRIES = 200`, `globalThis` singleton per ADR-005); resilient TheMealDB service (`lib/services/mealdb/` — `client.ts`, `schemas.ts`, `index.ts`, `DEFAULT_FETCH_TIMEOUT_MS = 8_000` via `AbortSignal.timeout`, two-path composition per ADR-004, `strArea → strCountry[]` resolution, dynamic `1..N` ingredients, `MEALDB_API_BASE_URL`); accessible app shell and error routes (`Layout`, `LoadingIndicator`, `pages/404.tsx`, `pages/_error.tsx`, `pages/api/health.ts`); unified `GET` form (`SearchBar`, `FilterPanel`, `ActiveFilters` per ADR-002); and SSR homepage and recipe detail routes (`pages/index.tsx`, `pages/meals/[id].tsx`, `MealDetail` `1:1` header per ADR-006) with tiered `Cache-Control` and `Netlify-CDN-Cache-Control` headers.
- **Blocks 8 & 8b (Automated Verification & Coverage):** Comprehensive Jest unit, component, API, and SSR tests with enforced `coverageThreshold` (`98%` statements, `95%` branches, `100%` functions, `98%` lines) and a feature-detected jsdom `<search>` prototype polyfill (`jest.setup.js`); plus `31` Playwright E2E tests (JS-enabled, `javaScriptEnabled: false`, `320px` mobile reflow, and `16` `@axe-core/playwright` WCAG 2.2 AA audits across `8` routes) backed by the zero-dependency `node:http` stub server (`e2e/mock-mealdb/server.mjs`).
- **Block 8c (Responsive Image Sizing & Grid Refinement):** Empirical `700×700` `strMealThumb` image ceiling documented in `docs/themealdb-api-contract.md` (Item 7) and ADR-006, side-by-side `1:1` detail header in `components/MealDetail.tsx`, and `grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3` homepage meal grid in `pages/index.tsx`.
- **Post-Review Hardening & ADR-007 (`5646795`, `7bfb7d1`):** Refactored form coordination to colocated state with `searchInputRef` + `FormData` (ADR-007), fixed cold-cache `countriesByArea` demonym resolution (`H1`), updated `MealCard` `sizes` (`H2`), added baseline HTTP security headers in `next.config.ts` (`H4`), modularised `lib/services/mealdb/` into `client.ts`, `schemas.ts`, and `index.ts` (`M1`), extracted shared `lib/domain/strings.ts` and `lib/http/cacheHeaders.ts` (`M1`, `M2`), simplified `getSafeReturnPath` and `safeMealThumbUrl` (`M4`), aligned homepage upstream load failures to HTTP `503` with PII-safe structured error logging (`M5`), pinned Node 22 LTS parity via `.nvmrc` and `package.json` `"engines"` (`M7`), and expanded Jest coverage to `31` suites.
- **Documentation Baseline:** `docs/DECISIONS.md` (ADR-001–ADR-007), `docs/themealdb-api-contract.md`, `docs/Assessment-Plan.md` (promoted from `tmp/` and cleaned), and `docs/CODE-REVIEW.md` are checked in; `docs/DECISIONS.md` and `docs/themealdb-api-contract.md` retain two stale figures and `"Block N"` phrasing targeted for cleanup in this block (`H3`), and `README.md` still contains the initial starter template.

---

## Scope & Non-Goals

- **In scope:**
  - Auditing and updating code comments and JSDoc across `lib/`, `pages/`, `components/`, `hooks/`, `types/`, `jest.setup.js`, and `e2e/` (comment and JSDoc edits only; no runtime logic changes).
  - Updating `docs/DECISIONS.md` and `docs/themealdb-api-contract.md` (`docs/CODE-REVIEW.md` H3: stripping `"Block N"` / `"Option A"` phrasing and correcting the two stale figures).
  - Archiving the original starter `README.md` to `docs/ORIGINAL-README.md` (updating `./REQUIREMENTS.md` to `../REQUIREMENTS.md` so the link resolves from `docs/`).
  - Rewriting `README.md` as a clear, self-contained engineering guide using British (UK) English.
  - Creating `docs/REQUIREMENTS-CHECKLIST.md` with `- [x]` / `- [ ]` checkboxes and clickable relative file + line-range links (`../file.ts#L...`) paired with symbol names covering every requirement in `REQUIREMENTS.md`.
  - Executing the manual browser verification pass (keyboard/focus, `320px` and `200%` zoom reflow, JS-disabled walkthrough, reduced motion and forced colours, plus a live TheMealDB smoke check) against `npm run build && npm start`.
  - Fixing only trivial copy or accessibility regressions if the manual walkthrough surfaces any (documenting any fix cleanly).
  - Verifying all internal Markdown links and line anchors resolve across `README.md`, `docs/ORIGINAL-README.md`, `docs/REQUIREMENTS-CHECKLIST.md`, `docs/Assessment-Plan.md`, `docs/plans/`, `docs/DECISIONS.md`, and `docs/themealdb-api-contract.md`, keeping `docs/Assessment-Plan.md` and `docs/plans/` cleanly checked in whilst confirming zero `tmp/` references or credentials remain across tracked docs.
- **Out of scope:**
  - Behavioural refactoring during the comment audit (keep edits strictly to comments and JSDoc unless manual verification surfaces a trivial copy or accessibility issue).
  - Netlify deployment configuration (`netlify.toml`), strict CSP headers, live HTTPS deployment URL, and GitHub Actions CI workflow (`.github/workflows/ci.yml`) — deferred to Block 9 (note that baseline HTTP security headers are already configured in `next.config.ts`).
  - Duplicating full ADRs from `docs/DECISIONS.md` or raw payload tables from `docs/themealdb-api-contract.md` inside `README.md` (summarise and link instead), or requiring `README.md` to prominently feature `docs/REQUIREMENTS-CHECKLIST.md` (keep `README.md` concise for reviewers whilst keeping `docs/REQUIREMENTS-CHECKLIST.md` clean and self-contained for personal reference).
  - Altering core architecture, caching mechanics, or Jest coverage thresholds.

---

## Ordered Implementation Steps

### 1. Audit & Align Code Comments and JSDoc Across the Codebase

Inspect comments and JSDoc across `lib/`, `pages/`, `components/`, `hooks/`, `types/`, `jest.setup.js`, and `e2e/` **before** capturing line anchors for `docs/REQUIREMENTS-CHECKLIST.md`:

- **Stale comment cleanup:** Correct or remove any comments or JSDoc that drifted during earlier refactors (e.g. `1–20` vs dynamic `1..N` ingredient parsing, `strArea`-only vs `strArea → strCountry[]` resolution, `16:9` vs `1:1` detail header, or outdated caching/SWR wording).
- **Complex-logic coverage (`REQUIREMENTS.md` Bonus Points):** Ensure concise, "why"-focused comments explain non-obvious invariants in:
  - `lib/services/mealdb/` (`client.ts`, `schemas.ts`, `index.ts`: two-path search/filter composition, `strArea → strCountry[]` resolution, allowlist canonicalisation, lean `searchMealSchema` caching, PII-safe structured logging, and error-envelope handling).
  - `lib/domain/meal.ts` (`parseInstructions` step-prefix deduplication and dynamic `1..N` ingredient parsing) and `lib/domain/strings.ts` (`dedupeStringsCaseInsensitive`).
  - `lib/utils.ts` (`getSafeReturnPath` open-redirect defence and canonical URL omission of defaults).
  - `lib/cache/serverCache.ts` (`ttlResolution: 0` for deterministic clock/fake-timer testing and `globalThis` HMR singleton) and `lib/http/cacheHeaders.ts` (public SWR tiers vs `no-store`).
  - `components/SearchBar.tsx`, `components/FilterPanel.tsx`, and `hooks/useIsLg.ts` (HTML5 `form="recipe-search-form"` cross-element association, ADR-007 `searchInputRef` + `FormData` coordination, `<noscript>` `"Apply Filters"`, and `useSyncExternalStore` SSR-open `<details>` collapsing on mobile mount).
  - `hooks/useRouteLoading.ts` (`~150ms` delay threshold to avoid spinner flashes on cached navigations) and `jest.setup.js` (feature-detected `<search>` prototype polyfill).
- **Editorial hygiene:** Ensure consistent British (UK) English spelling, avoid noisy comments that restate obvious code, keep zero `tmp/` references or credentials, and restrict diffs strictly to comments and JSDoc.

### 2. Clean Up `docs/DECISIONS.md` and `docs/themealdb-api-contract.md` (`CODE-REVIEW.md` H3)

Before drafting `README.md`, resolve the H3 documentation items in `docs/DECISIONS.md` and `docs/themealdb-api-contract.md`:

- **In `docs/DECISIONS.md`:**
  - Remove internal block labels at `L64` (`when Playwright specs are introduced in Block 8` → `for Playwright end-to-end specs`), `L95` (`Post-Block 3b/3c Verification` → `Empirical API Contract Verification`), `L98` (`Accordingly, Block 3c preserves...` → `Accordingly, the service layer preserves...`), and `L109` (`(Blocks 6–7)` removed).
  - Fix `L115`: update `~70–90 lines` to `~208 lines` for `lib/cache/serverCache.ts`.
  - Fix `L149`: update `~43 checkboxes` to `~205 checkboxes` (`14` categories + `191` unique areas served by live TheMealDB).
- **In `docs/themealdb-api-contract.md`:**
  - Replace `L60` `Mitigation (Block 3c — Option A):` with `Mitigation:`.
  - Replace `L62` `Mitigation (Block 3c):` with `Mitigation:`.

### 3. Verify Exact Repository Facts Before Drafting

Cross-check every number, symbol, header, and script against the current codebase and run `npm run test:coverage` before writing `README.md`:

- **`package.json` scripts & Node runtime:** `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:watch`, `test:coverage`, `test:e2e`, `test:e2e:run`; `.nvmrc` (`22`) and `"engines": { "node": ">=22" }`.
- **Environment variable (`.env.example`):** `MEALDB_API_BASE_URL` (optional server-side override defaulting to `https://www.themealdb.com/api/json/v1/1`).
- **Domain & validation bounds (`lib/schemas/query.ts`, `lib/domain/pagination.ts`, `lib/domain/meal.ts`):** `MAX_SEARCH_LENGTH = 200`, `MAX_FILTER_VALUES = 50`, `MAX_FILTER_VALUE_LENGTH = 100`, `DEFAULT_PAGE_SIZE = 12`, `/^\d{1,20}$/` meal ID validation, strict `https:` YouTube (`youtube.com`/`youtu.be`) and TheMealDB thumbnail URL allowlists, and `getSafeReturnPath` open-redirect protection.
- **Service & cache constants (`lib/cache/serverCache.ts`, `lib/services/mealdb/`):** `DEFAULT_MAX_ENTRIES = 200`, `METADATA_TTL_MS = 24h`, `QUERY_TTL_MS = 5m`, `DEFAULT_FETCH_TIMEOUT_MS = 8_000`, `shouldCache` guards, and `invalidateMealDbCache` / `invalidateMealById`.
- **HTTP, CDN & security headers (`lib/http/cacheHeaders.ts`, `pages/index.tsx`, `pages/meals/[id].tsx`, `pages/api/health.ts`, `next.config.ts`):**
  - Default homepage (`!hasActiveQuery`): `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400` and `Netlify-CDN-Cache-Control: public, durable, s-maxage=3600, stale-while-revalidate=86400`.
  - Active homepage query & valid `/meals/[id]`: `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` and `Netlify-CDN-Cache-Control: public, durable, s-maxage=60, stale-while-revalidate=300`.
  - Upstream failures (`503` on recipe load failures, `200` on partial metadata degradation), `404` responses, and `/api/health`: `Cache-Control: no-store`.
  - Baseline HTTP security headers in `next.config.ts`: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and `X-Frame-Options: DENY`.
- **Test & coverage baseline:** `31` Jest suites (confirm exact passing test count from `npm run test:coverage`) satisfying `coverageThreshold` (`98%` statements, `95%` branches, `100%` functions, `98%` lines); `31` Playwright tests including `16` `@axe-core/playwright` WCAG 2.2 AA audits across `8` routes.

### 4. Preserve Original Starter `README.md` (`docs/ORIGINAL-README.md`)

Before replacing `README.md`, copy the starter `README.md` contents verbatim into `docs/ORIGINAL-README.md` so the original assessment instructions and submission guidelines are preserved and referenceable:

- Keep the original text and headings intact.
- Update only the relative `./REQUIREMENTS.md` link to `../REQUIREMENTS.md` so it resolves cleanly from inside `docs/`.

### 5. Author Engineering `README.md`

Organise `README.md` using the following crisp, scannable blueprint:

1. **Overview & Key Highlights:** Concise summary of the Recipe Finder application and engineering priorities (no-JS progressive enhancement, resilient SSR, WCAG 2.2 AA accessibility, two-tier caching, baseline security headers, and strict test coverage), linking to [REQUIREMENTS.md](./REQUIREMENTS.md), [docs/DECISIONS.md](./docs/DECISIONS.md), [docs/themealdb-api-contract.md](./docs/themealdb-api-contract.md), and optionally [docs/ORIGINAL-README.md](./docs/ORIGINAL-README.md) or [docs/Assessment-Plan.md](./docs/Assessment-Plan.md).
2. **Tech Stack & Runtime:** Pinned core dependencies (Next.js `16.5.1` Pages Router, React `19.3.1`, TypeScript `6.0.3` strict mode, Tailwind CSS `4.3.5`, Zod `4.6.7`, `lru-cache` `11.6.0`, Jest `30.5.2` + React Testing Library, Playwright `1.66.0` + `@axe-core/playwright` `4.14.1`) and Node 22+ LTS compatibility (`.nvmrc` + `"engines": { "node": ">=22" }`).
3. **Getting Started, Configuration & Scripts:**
   - `npm install`, `npm run dev`, and optional `.env.example` / `MEALDB_API_BASE_URL` configuration.
   - Complete scripts table (`dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:watch`, `test:coverage`, `test:e2e`, `test:e2e:run`), noting that Next.js 16 decouples ESLint from `next build` so `npm run lint` and `npm run typecheck` run explicitly, and noting `npx playwright install chromium` for first-time E2E runs.
4. **Architecture & Directory Layout:**
   - Functional Core (`lib/domain/`, `lib/schemas/`, `lib/utils.ts`) vs. Imperative Shell (`lib/cache/`, `lib/http/cacheHeaders.ts`, `lib/services/mealdb/`, `pages/`, `components/`, `hooks/`).
   - Concise directory tree showing `components/`, `hooks/`, `lib/`, `pages/`, `tests/`, and `e2e/`.
   - Summary table of [ADR-001](./docs/DECISIONS.md#adr-001-standardise-on-a-light-only-palette) through [ADR-007](./docs/DECISIONS.md#adr-007-colocated-form-state-with-ref-and-formdata-coordination) linking to `docs/DECISIONS.md`.
5. **Progressive Enhancement & No-JS Form Topology:**
   - Explain the unified `<form id="recipe-search-form" method="GET" action="/">` topology (ADR-002) with `form="recipe-search-form"` directly on every `<input type="checkbox">` and on the `<noscript>`-wrapped `"Apply Filters"` `<button type="submit">`.
   - Note colocated form state with `searchInputRef` + `FormData` coordination (ADR-007), SSR-open `<details open={isOpen}>` driven by `useIsLg()` (`useSyncExternalStore` with `getServerSnapshot = () => true`, `<summary className="lg:hidden">`, collapsing on mobile JS mount `< 1024px`), progressive `<Link>` controls (`"Clear all"`, pagination, `"Back to search results"`), and JS enhancements (scroll-preserving `router.push(..., { scroll: false })`, `~150ms`-delayed `LoadingIndicator` with `aria-busy`, and permanently mounted `role="status"` live announcements).
6. **TheMealDB API Contract & Resilience:**
   - Summarise empirically verified quirks from [docs/themealdb-api-contract.md](./docs/themealdb-api-contract.md): HTTP `200` error envelopes (`{ meals: null }`, `{ meals: "Invalid ID" }`), `strArea ↔ strCountry` demonym resolution, two-path search/filter composition without N+1 `lookup.php` calls (ADR-004), dynamic `1..N` ingredient parsing and trimmed meal sorting, and the `700×700` image resolution ceiling behind the `1:1` detail header (ADR-006).
   - Document boundary safeguards inside `lib/services/mealdb/` (`client.ts`, `schemas.ts`, `index.ts`): Zod validation, allowlist canonicalisation before upstream fan-out, `AbortSignal.timeout(8_000)`, discriminated-union `ServiceResult<T>`, PII-safe structured error logging, and URL/return-path allowlisting.
7. **Caching & Invalidation Strategy:**
   - Present a clear two-tier table:
     - **Layer 1 — Upstream Data Cache (`ServerCache` in `lib/cache/serverCache.ts`):** Bounded `lru-cache` (`DEFAULT_MAX_ENTRIES = 200`) attached to `globalThis` (ADR-005), tiered TTLs (`24h` metadata vs. `5m` queries/details), lean `searchMealSchema` entries, `shouldCache` preventing negative caching of empty/not-found responses, never caching upstream errors, and targeted invalidation via `invalidateMealDbCache(prefix)` and `invalidateMealById(id)`.
     - **Layer 2 — HTTP & CDN Edge Cache (`lib/http/cacheHeaders.ts` used by `pages/index.tsx`, `pages/meals/[id].tsx`, `pages/api/health.ts`):** `s-maxage=3600, stale-while-revalidate=86400` on default homepage, `s-maxage=60, stale-while-revalidate=300` on active queries and valid recipe details (paired with `Netlify-CDN-Cache-Control: public, durable, ...`), and `no-store` on failures, `404` responses, and `/api/health`.
   - Explain the explicit trade-off: `ServerCache` delegates LRU eviction and TTL expiry to `lru-cache` while offloading `stale-while-revalidate` to HTTP/CDN headers rather than spawning unawaited in-process Node background promises.
8. **Testing Strategy & Verification:**
   - Explain hybrid test placement (ADR-003), Jest + RTL (`31` suites — citing exact verified test count from Step 3) with global `coverageThreshold` gates (`98%` statements, `95%` branches, `100%` functions, `98%` lines), `@jest-environment node` boundary tests with injectable `fetch`, the feature-detected `<search>` polyfill in `jest.setup.js`, and the offline `31`-test Playwright suite backed by `e2e/mock-mealdb/server.mjs`.
9. **Accessibility: Automated vs. Manual Verification:**
   - Clearly distinguish what `@axe-core/playwright` (`16` WCAG 2.2 AA audits across `8` routes in both JS-enabled and JS-disabled modes) proves automatically versus what requires human verification (`Tab` focus order and `:focus-visible` visibility, *Focus Not Obscured* under `scroll-padding-top`, screen-reader landmark flow, `320px` and `200%` zoom reflow ergonomics, `prefers-reduced-motion`, and `forced-colors` borders).
10. **Production-Hardening Notes:**
    - **Distributed cache & stampede protection:** Swap `lru-cache` for Redis (e.g. Upstash Redis) or Netlify Blobs behind the `ServerCache` adapter per ADR-005, adding cross-instance singleflight/request coalescing for cold misses.
    - **On-demand & webhook invalidation:** Expose an authenticated/signed invalidation endpoint calling `invalidateMealById` / `invalidateMealDbCache` alongside CDN cache-tag or path purges.
    - **Serverless runtime caveats:** Explain that in-memory `globalThis` cache state is warm-instance best-effort only (not shared across concurrent serverless invocations), and that unawaited in-memory SWR background promises risk suspension once an HTTP response flushes — reinforcing the decision to keep SWR at the CDN layer (`Cache-Control` / `Netlify-CDN-Cache-Control`).
    - **Operations & Security:** Baseline HTTP security headers are configured in `next.config.ts` (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`); layer strict nonce/hash CSP headers at the edge (`netlify.toml`) alongside automated CI running `lint`, `typecheck`, `test:coverage`, `build`, and offline Playwright on Node 22 LTS.

### 6. Create Requirements Traceability Checklist (`docs/REQUIREMENTS-CHECKLIST.md`)

Create a self-contained tick-off checklist covering every requirement in `REQUIREMENTS.md` and the original Submission Guidelines preserved in [docs/ORIGINAL-README.md](./ORIGINAL-README.md):

- **Requirement groups covered:**
  - `1.1–1.5` (Search Functionality)
  - `2.1–2.6` (Filtering System)
  - `3.1–3.4` (Meal List View)
  - `4.1–4.7` (Pagination)
  - `5.1–5.7` (Recipe Detail Page)
  - `6.1–6.3` (API Caching)
  - `7.1–7.2` (Error Handling)
  - `8.1` (Testing: Components, API service functions, Caching implementation, plus SSR and E2E/accessibility verification)
  - General Must Haves (`4` items), Bonus Points (`4` items — including the audited code comments), and Submission Guidelines (marking repo-publication steps `- [ ]` until ready to submit).
- **Entry format:** For every requirement, include:
  - A Markdown task checkbox (`- [x]` once verified against code, tests, or manual checks).
  - Clickable relative Markdown links with exact symbol names and verified line anchors captured *after* Step 1 (e.g. ``[`searchAndFilterMeals`](../lib/services/mealdb/index.ts#L...)``) for both implementation files and test files (Jest unit/RTL/SSR and Playwright E2E/no-JS/axe).
  - A concise one-line note stating *how* the requirement is satisfied.
- **Presentation:** Keep `docs/REQUIREMENTS-CHECKLIST.md` clean, written in British (UK) English, and free of `tmp/` references or credentials so it renders cleanly in both IDE Markdown preview and GitHub.

### 7. Complete Manual Browser Verification Pass

Run `npm run build && npm start` and inspect `http://localhost:3000` (using an isolated browser session / Chrome DevTools) against the live TheMealDB API, then tick off the manual verification items in `docs/REQUIREMENTS-CHECKLIST.md` once confirmed:

1. **Keyboard-only navigation & `:focus-visible`:**
   - `Tab` from initial load through `"Skip to main content"` → `<main id="main-content">`, `SearchBar`, `FilterPanel` checkboxes, `ActiveFilters` remove buttons and `"Clear all"`, `MealCard` links, `Pagination` links, `MealDetail` `"Back to search results"` and YouTube link, and `<footer>`.
   - Confirm `2px` focus rings remain clearly visible and never obscured (`scroll-padding-top: 5rem`).
2. **Viewport reflow (`320px` mobile & `200%` browser zoom on `1280×800`):**
   - Confirm `document.documentElement.scrollWidth <= document.documentElement.clientWidth` across homepage, filtered results, unmatched empty state, and recipe detail.
   - Confirm `ActiveFilters` pills and `Pagination` controls wrap cleanly and mobile `<details>` filter collapse/expand feels natural.
3. **JavaScript-disabled walkthrough:**
   - Disable JavaScript in DevTools; confirm desktop `FilterPanel` renders open immediately without clicking `<summary>`, `<noscript>` `"Apply Filters"` is visible, cross-element submission works from both `"Search"` and `"Apply Filters"` (preserving search + Category + migrated Area such as `Belgian` or `Indian`), badge removal, `"Clear all"`, pagination, recipe detail, `"Back to search results"`, and `320px` mobile native `<summary>` toggle all work cleanly.
4. **Inclusive CSS preferences:**
   - Emulate `prefers-reduced-motion: reduce` (confirm transitions/progress animations collapse cleanly) and `forced-colors: active` (confirm badge and tag pill boundaries remain visible via `border border-transparent`).
5. **Live TheMealDB smoke check:**
   - Verify live search (`"chicken"`), migrated area filtering (`"French"`, `"Indian"`, `"Belgian"`), pagination (`Category: Chicken`), valid recipe detail (`/meals/52772`), non-existent numeric ID (`/meals/5309988` → `404`), and malformed non-numeric ID (`/meals/5309988xxx` → `404`).

### 8. Self-Contained Hygiene & Link Audit

- Verify every relative file link, `#adr-*` anchor, and `#L...` line anchor across `README.md`, `docs/ORIGINAL-README.md`, `docs/REQUIREMENTS-CHECKLIST.md`, `docs/Assessment-Plan.md`, `docs/plans/`, `docs/DECISIONS.md`, and `docs/themealdb-api-contract.md` (`./REQUIREMENTS.md`, `../REQUIREMENTS.md`, `./docs/DECISIONS.md`, `./docs/themealdb-api-contract.md`, `./docs/ORIGINAL-README.md`, `./docs/Assessment-Plan.md`, `../lib/...`, `../components/...`, `../pages/...`, `../tests/...`, `../e2e/...`) resolves to an existing file, heading, or line range.
- Confirm zero `tmp/` references or credentials remain anywhere in tracked docs (`README.md`, `docs/Assessment-Plan.md`, `docs/plans/`, `docs/DECISIONS.md`, `docs/themealdb-api-contract.md`, `docs/ORIGINAL-README.md`, `docs/REQUIREMENTS-CHECKLIST.md`) and use consistent British (UK) English spelling throughout. (`MaPS` / `maps-apps` references in `docs/Assessment-Plan.md` and `docs/CODE-REVIEW.md` are intentionally retained.)

---

## Pitfalls & Guardrails

- **Preserve before overwriting:** Copy `README.md` to `docs/ORIGINAL-README.md` *before* rewriting `README.md`, and update its `./REQUIREMENTS.md` link to `../REQUIREMENTS.md` so no links break inside `docs/`.
- **Comment-audit discipline:** Keep Step 1 strictly to comments and JSDoc without changing runtime logic, and run it *before* Step 6 so `#L...` line anchors in `docs/REQUIREMENTS-CHECKLIST.md` match the final line numbers.
- **Resilient traceability links:** Always pair relative `#L...` links in `docs/REQUIREMENTS-CHECKLIST.md` with the exact symbol name (e.g. ``[`getSafeReturnPath`](../lib/utils.ts#L...)``) so references remain navigable in both IDE and GitHub even if later edits shift line numbers.
- **Accuracy against `ServerCache` (ADR-005):** Do not claim in-process background SWR promises or singleflight deduplication are implemented in `lib/cache/serverCache.ts`. State accurately that `ServerCache` delegates LRU eviction and TTL expiry to `lru-cache`, while HTTP/CDN headers (`Cache-Control` and `Netlify-CDN-Cache-Control`) handle `stale-while-revalidate`, and note the serverless unawaited-promise suspension caveat as a production design rationale.
- **Tracked docs hygiene:** Never leave `tmp/` references, internal personal notes, or credentials in any tracked doc (`README.md`, `docs/Assessment-Plan.md`, `docs/plans/`, `docs/DECISIONS.md`, `docs/themealdb-api-contract.md`, `docs/ORIGINAL-README.md`, `docs/REQUIREMENTS-CHECKLIST.md`). `MaPS` / `maps-apps` references in `docs/Assessment-Plan.md` and `docs/CODE-REVIEW.md` are intentionally retained.
- **No premature deployment claims:** Do not invent or link a live Netlify URL in `README.md` ahead of Block 9.
- **British (UK) English consistency:** Use UK spelling throughout (`standardise`, `normalise`, `serialise`, `optimise`, `organise`, `behaviour`, `colour`, `centre`, `labelled`, `catalogue`) while preserving exact US spelling for technical identifiers (`color-scheme`, `forced-colors`, `prefers-reduced-motion`, `colorScheme`).
- **Conciseness:** Keep `README.md` concise and scannable for reviewers — link to `docs/DECISIONS.md` and `docs/themealdb-api-contract.md` instead of copying full ADRs or sample payloads.

---

## Verification Checklist (Standing Gate)

Run in order before committing Block 7b:

1. `npm run lint` — `0` errors, `0` warnings.
2. `npm run typecheck` — `0` errors.
3. `npm run test:coverage` — `31` suites pass (record exact verified test count) and satisfy all `coverageThreshold` gates.
4. `npm run build` — production Next.js build succeeds cleanly.
5. `npm run test:e2e:run` (or `npm run test:e2e`) — all `31` Playwright tests pass with zero WCAG 2.2 AA axe violations.
6. Manual verification & hygiene audit completed: review comment-only diffs via `git diff` (confirming zero runtime logic changes), confirm `grep -rn "tmp/" docs/ README.md` returns zero matches, complete the browser walkthrough (keyboard/focus, `320px` & `200%` zoom reflow, JS-disabled walkthrough, reduced motion & forced colours, live TheMealDB smoke check), and validate every Markdown link and `#L...` anchor across `README.md`, `docs/ORIGINAL-README.md`, `docs/REQUIREMENTS-CHECKLIST.md`, `docs/DECISIONS.md`, and `docs/themealdb-api-contract.md`.
