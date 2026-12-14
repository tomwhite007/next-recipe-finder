# Architecture & Design Decisions

This log records key architectural decisions, trade-offs, and assumptions made while building the Recipe Finder application.

| ID | Decision | Status |
| --- | --- | --- |
| [ADR-001](#adr-001-standardise-on-a-light-only-palette) | Standardise on a light-only palette | Accepted |
| [ADR-002](#adr-002-unified-get-form-via-html5-form-attribute) | Unified GET form via HTML5 `form` attribute | Accepted |
| [ADR-003](#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes) | Hybrid test placement (co-located modules and top-level `tests/` for routes) | Accepted |
| [ADR-004](#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication) | Two-path search and filter composition with scoped deduplication | Accepted |
| [ADR-005](#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis) | Bounded in-memory cache adapter via `lru-cache` (simulating Redis) | Accepted |
| [ADR-006](#adr-006-side-by-side-11-recipe-detail-header-matching-themealdbs-700700-image-ceiling) | Side-by-side 1:1 recipe detail header matching TheMealDB's 700×700 image ceiling | Accepted |
| [ADR-007](#adr-007-colocated-form-state-with-ref-and-formdata-coordination) | Colocated form state with ref-and-`FormData` coordination | Accepted |
| [ADR-008](#adr-008-two-level-server-cache-in-memory-l1--netlify-blobs-l2) | Two-level server cache (in-memory L1 + Netlify Blobs L2) | Accepted |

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
  - Couples `FilterPanel` to `SearchBar`'s shared `formId` prop; because `jsdom` does not parse `<noscript>` children as live interactive DOM, Jest/RTL unit tests assert `form={formId}` attributes, roles, labels, and `FormData` collection across external `form={formId}` controls, while real cross-element form submission (from both `"Search"` and `<noscript>` `"Apply Filters"`, with JS enabled and `javaScriptEnabled: false`) is verified in a real browser / Playwright.
  - Submitting filters with an empty search input in no-JS mode emits `search=` in the query string, which `parseSearchParams` normalises away.
- **Reversal Guide (Converting to Separate Forms + `<input type="hidden">`):**
  The URL contract (`GET /?search=...&category=...&area=...`), `getServerSideProps`, `lib/domain/*`, `lib/cache/*`, `lib/services/mealdb/`, `ActiveFilters`, `Pagination`, and `/meals/[id]` remain completely untouched. To reverse this decision:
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
  - Rely on Jest's default `**/?(*.)+(spec|test).[jt]s?(x)` matching so `tests/**/*.test.ts(x)` is discovered automatically without extra Jest configuration (with `e2e/` excluded via Jest's `testPathIgnorePatterns` for Playwright end-to-end specs).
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
  - Assumes TheMealDB's `search.php` continues to return unique `idMeal` entries per query; if an upstream anomaly were ever observed, deduplication can be added at the service boundary in `lib/services/mealdb/` without changing the domain contract.
- **Live Contract Update (Empirical API Contract Verification):**
  - This ADR was written before empirical `curl` verification of the live API (`docs/themealdb-api-contract.md`). Probing showed two discrepancies against the original `Context` assumptions above, neither of which invalidates the two-path architecture:
    1. `filter.php` responses now include nullable `strArea` and `strCountry` fields alongside `{ idMeal, strMeal, strMealThumb }`, while still accepting only a single filter value per request and omitting `strCategory` and detail fields—so the two-path composition strategy remains necessary.
    2. TheMealDB has undergone a partial `strArea → strCountry` migration in which `filter.php?a=` returns `{"meals": null}` for major demonyms listed by `list.php?a=list` (`American`, `French`, `Indian`, `Afghan`, `Belgian`, `Dominican`), whereas querying `strCountry` (`United States`, `France`, `India`, `Afghanistan`, `Belgium`, `Dominica`) succeeds across both legacy and migrated meals. Accordingly, the service layer preserves canonical `strArea` demonyms as user-facing labels and URL parameters, caches the `strArea → strCountry[]` map from `list.php?a=list`, resolves demonyms to `strCountry` targets on Path 2 (`filter.php?a=`), and matches both `strArea` and `strCountry` inside `filterMeals` on Path 1 (`search.php`).

---

## ADR-005: Bounded In-Memory Cache Adapter via `lru-cache` (Simulating Redis)

- **Status:** Accepted
- **Context:** Under Next.js Pages Router (`getServerSideProps`), upstream `fetch` calls to TheMealDB are not cached by the framework (unlike App Router's built-in Data Cache). Multi-select search, filter, and pagination queries generate high URL cardinality that frequently misses page-level CDN caches while requesting the same underlying upstream endpoints (`list.php?c=list`, `list.php?a=list`, `filter.php?c=...`, `lookup.php?i=...`). In a multi-instance or serverless production deployment, **Redis** (e.g. Upstash Redis, Azure Cache for Redis, or platform equivalents such as Netlify Blobs) is the obvious choice for a shared upstream API data cache. However, requiring a running Redis server or hosted cloud credentials would break frictionless local review (`npm install && npm test && npm run dev`) and offline CI execution.
- **Decision:** Simulate Redis locally using the zero-dependency `lru-cache` package as a bounded, TTL-aware in-memory backing store behind a thin, application-owned `ServerCache` adapter (`lib/cache/serverCache.ts`), attached to `globalThis` so entries survive Next.js development HMR:
  - **Thin Redis-shaped adapter:** Expose a small contract (`get`, `set`, `getOrSet`, `invalidate`, `invalidateByPrefix`, `clear`, `getStats`) so `lib/services/mealdb/` depends only on `ServerCache` and never imports `lru-cache` directly.
  - **Delegate low-level mechanics, own domain policy:** Let `lru-cache` handle bounded LRU eviction (`max`) and TTL expiration rather than hand-rolling eviction or background-refresh concurrency primitives; keep caching policy (tiered TTLs per endpoint, key prefixes, explicit invalidation, and never caching upstream errors) in our own code.
  - **Pair with HTTP/CDN caching:** Set `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` on healthy `getServerSideProps` responses so edge/CDN caching handles page-level stale-while-revalidate cleanly without custom Node background-promise machinery.
- **Alternatives Considered:**
  - *Running Redis directly (local Docker or hosted cloud Redis):* The right production solution for shared multi-instance / serverless caching, but introduces external infrastructure, credential management, and an extra runtime failure mode for reviewers running the repository locally.
  - *Hand-rolling an in-memory LRU + SWR + singleflight cache:* Avoids adding a dependency, but duplicates battle-tested eviction logic and introduces subtle concurrency and mid-flight invalidation edge cases that are unnecessary when `lru-cache` + CDN `stale-while-revalidate` already satisfy every requirement.
  - *HTTP `Cache-Control` headers only (no upstream data cache):* Zero server cache code, but leaves distinct search/filter/page combinations repeatedly querying TheMealDB for shared metadata (`categories`/`areas`) and filter lists, and lacks programmatic invalidation and unit-testable caching logic (`REQUIREMENTS.md` 6.2, 8.1).
- **Trade-offs & Consequences:**
  - Preserves zero-infrastructure local setup and deterministic Jest fake-timer testing while keeping `lib/cache/serverCache.ts` concise (~208 lines) and straightforward to audit.
  - Bounds server memory against arbitrary user search queries (`max` entry cap) and cleanly supports key, prefix, and full invalidation.
  - In serverless production environments, in-memory state is warm-instance best-effort only and is not shared across concurrent instances.
- **Production Migration Path (Swapping `lru-cache` for Redis):**
  Because the service layer talks exclusively to the `ServerCache` adapter (and `getOrSet` is already `async`), replacing `lru-cache` with Redis (or Netlify Blobs) is isolated to `lib/cache/serverCache.ts`: swap the backing client, serialise/deserialise JSON values with Redis `PX` TTLs, and implement `invalidateByPrefix` via Redis key scanning/tag sets without touching `lib/services/mealdb/` or any page route.
- **Evolution:** Extended in [ADR-008](#adr-008-two-level-server-cache-in-memory-l1--netlify-blobs-l2) to pair the local `lru-cache` L1 store with an automatic Netlify Blobs L2 backing store in Netlify serverless runtimes.

---

## ADR-006: Side-by-Side 1:1 Recipe Detail Header Matching TheMealDB's 700×700 Image Ceiling

- **Status:** Accepted
- **Context:** Empirical verification against TheMealDB (`docs/themealdb-api-contract.md`) confirms that the bare `strMealThumb` URL is the highest-resolution asset available at `700×700` (`1:1` square across 25/25 sampled meals spanning IDs `52769`–`53450`); the documented size suffixes only downscale (`/large` is `500×500`, `/medium` is `350×350`, `/small` and `/preview` are `150×150`), and certain upstream photos (e.g. meal `53281`, *Algerian Kefta (Meatballs)*) are already upscaled/soft at source. Stretching a `700×700` square photo across a full-width `16:9` hero banner inside `max-w-4xl` (`896px`) crops roughly 44% of the image vertically, upscales `700px` to `894px` CSS px (`1788` physical px on 2× Retina displays), magnifies upstream softness, and causes `<Image>` to request `w=1920`.
- **Decision:** Use a responsive side-by-side header in `components/MealDetail.tsx` (`grid-cols-1 sm:grid-cols-[18rem_minmax(0,1fr)] md:grid-cols-[22rem_minmax(0,1fr)]`) pairing a `1:1` image column (`288×288` on `sm`, `352×352` on `md+`) with vertically centred title, category/cuisine badges, and recipe tags. Below `640px`, stack the photo full-width using `aspect-square w-full max-h-96` (`384px` max height, transitioning smoothly from a `1:1` square on phones to a gentle `~16:10` landscape crop up to `639px`, reset via `sm:max-h-none` in the side-by-side layout). Mirror the same footprint on the `"No image available"` fallback. Configure `<Image>` with `loading="eager"`, `fetchPriority="high"`, and `sizes="(max-width: 639px) 100vw, (max-width: 767px) 288px, 352px"`.
- **Alternatives Considered:**
  - *Full-width `16:9` hero banner (`max-w-4xl`):* Gives dramatic widescreen emphasis, but crops square food photography heavily and forces ~2.55× Retina upscaling beyond TheMealDB's `700×700` ceiling.
  - *Narrower single-column detail layout (`max-w-xl`):* Reduces image upscaling, but cramps two-column ingredient lists and long cooking instructions on desktop.
  - *Appending `/large` to `strMealThumb`:* Counterintuitively yields a smaller `500×500` image than the bare `700×700` URL.
- **Trade-offs & Consequences:**
  - Aligns tablet/desktop rendering (`288×288` on `sm`, `352×352` on `md+` → `704×704` physical px at 2× DPR) almost 1:1 with TheMealDB's `700×700` ceiling, eliminating upscaling and vertical cropping while lowering the requested Next.js Image candidate from `w=1920` to `w=750`.
  - Below `640px`, the stacked photo fills the card cleanly without vertical sprawl (`<= 384px` tall, `<= 606px` wide, staying below `700px` CSS width and consistent with mobile `MealCard` rendering).
  - Satisfies `REQUIREMENTS.md` 5.2 (*"Display full-size meal image"*) by showing the complete, uncropped full-resolution image rather than a cropped banner or `/preview` thumbnail, whilst preserving `320px` mobile reflow.
  - Pairing `loading="eager"` with `fetchPriority="high"` (omitting `next/image`'s `preload` prop) preserves React 19's automatic SSR `<link rel="preload">` for direct loads of `/meals/[id]` whilst eliminating duplicate SSR preload tags and late `next/head` client-navigation preload warnings in Chrome.
  - Trades away a full-bleed widescreen hero for a compact editorial header, and cannot recover detail that is absent in low-resolution upstream uploads such as meal `53281`.

---

## ADR-007: Colocated Form State with Ref-and-`FormData` Coordination

- **Status:** Accepted
- **Context:** `SearchBar` and `FilterPanel` must preserve unsaved draft search text when a user toggles filter checkboxes and accumulate rapid consecutive checkbox clicks before `getServerSideProps` returns updated URL props. Lifting shared search/filter state into `pages/index.tsx` (`Home`) via a shared hook causes every keystroke or checkbox toggle to re-render `Home`, the untouched sibling control, `ActiveFilters`, up to 12 `MealCard` components, and `Pagination`—or otherwise requires `React.memo`, `useCallback`, and ref-synchronisation ceremony to prevent those re-renders.
- **Decision:** Colocate each control's client state inside the component that owns it and coordinate across the two siblings using a single DOM ref and native HTML5 `FormData`:
  - **`components/SearchBar.tsx`:** Owns `draftSearch` via `useState` (re-synchronising during render when the committed `searchQuery` prop changes), attaches an optional `inputRef` to `<input type="search">`, and on JS submit reads checked external `category` and `area` controls via `new FormData(event.currentTarget)` (building directly on ADR-002's `form={formId}` association) before calling `router.push(..., { scroll: false })`.
  - **`components/FilterPanel.tsx`:** Owns `optimisticCategories` and `optimisticAreas` via `useState` (re-synchronising during render when committed `selectedCategories` / `selectedAreas` props change), reads `searchInputRef?.current?.value ?? searchQuery` strictly inside its checkbox `onChange` handler (never during render), updates optimistic state, and calls `router.push(..., { scroll: false })`.
  - **`pages/index.tsx` (`Home`):** Remains stateless with respect to form inputs, creating `const searchInputRef = useRef<HTMLInputElement>(null)` and passing it to both `SearchBar` and `FilterPanel`.
- **Alternatives Considered:**
  - *Lifted shared view-model hook (`useFilterForm`) in `Home` (plain, or paired with `React.memo`, `useCallback`, ref-backed handlers, and a `children`-slot wrapper):* Either re-renders unrelated homepage and sibling components on every keystroke, or adds memoisation and ref-synchronisation complexity unnecessary for ~205 checkboxes (14 categories and 191 unique areas served by live TheMealDB) and 12 cards.
  - *Fully uncontrolled inputs (`defaultValue` / `defaultChecked`) with `form.requestSubmit()`:* Eliminates React form state altogether, but requires imperative `useEffect` DOM syncing (`querySelectorAll`) to update checkboxes on external URL resets (`"Clear all"`, `ActiveFilters` badge removal, or browser Back/Forward) without stealing keyboard focus via `key` remounts.
  - *External micro-store (`useSyncExternalStore`):* Over-engineered for a single search input and two checkbox groups.
- **Trade-offs & Consequences:**
  - Isolates keystroke re-renders to `SearchBar` and checkbox re-renders to `FilterPanel`, leaving `Home` and the search results subtree untouched until SSR responds—without `React.memo`, `useCallback`, or `useEffect` DOM mutations.
  - Keeps both components 100% controlled internally, preserving immediate optimistic mobile summary counts (`Filters (N active)`), `"Clear all"` visibility, and keyboard focus across external resets.
  - Introduces a narrow, read-only DOM ref bridge (`searchInputRef`, read strictly inside event handlers to satisfy React 19 `react-hooks/refs`) with a clean fallback to committed `searchQuery` when `FilterPanel` is rendered standalone.
  - Couples `SearchBar` and `FilterPanel` directly to `next/router`'s `useRouter` for client-side navigation (readily mocked in Jest and consistent with `FilterPanel`'s existing `useIsLg` hook usage).

---

## ADR-008: Two-Level Server Cache (In-Memory L1 + Netlify Blobs L2)

- **Status:** Accepted
- **Context:** Under [ADR-005](#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis), `ServerCache` kept upstream TheMealDB responses solely inside a process-local `lru-cache` instance. Whilst ideal for zero-infrastructure local development, Jest tests, and offline Playwright runs, serverless runtimes (such as Netlify Functions) spin up isolated, ephemeral function instances where process-local memory is lost across cold starts and unshared across concurrent instances.
- **Decision:** Keep `lru-cache` as a fast warm-instance **L1** cache and introduce an optional **L2** `CacheBackingStore` interface implemented by `lib/cache/netlifyBlobsStore.ts` (`@netlify/blobs`), wired automatically in `getServerCache()` when `isNetlifyBlobsEnvironment()` detects `NETLIFY_BLOBS_CONTEXT` or `NETLIFY === "true"`:
  - **Lazy store resolution:** Never invoke `@netlify/blobs`'s `getStore()` at module import or `createNetlifyBlobsStore()` construction time; resolve the store inside each async operation so Netlify's per-request Blobs context is always populated.
  - **Explicit `expiresAt` envelope TTLs:** Because Netlify Blobs provides no native per-key TTL, wrap values in `{ value, expiresAt }`. On L2 hits, re-hydrate L1 using the remaining TTL (`expiresAt - now()`) and delete expired L2 blobs lazily on read.
  - **URL-safe, length-bounded prefix-preserving keys:** Percent-encode cache keys and dots (`encodeBlobKey`), skipping L2 writes/reads when an encoded key exceeds `512` bytes (`MAX_BLOB_KEY_BYTES`, leaving those entries in L1 under Netlify Blobs' `600`-byte key ceiling) whilst preserving exact prefix matching for `list({ prefix, paginate: true })` and using `store.deleteAll()` for full clears.
  - **Async invalidation & graceful degradation:** Make `invalidate`, `invalidateByPrefix`, and `clear` (plus the service-layer wrappers `invalidateMealDbCache` and `invalidateMealById`) `async` so L1 and L2 stay consistent; catch backing-store failures inside `ServerCache` with PII-safe warnings (`operation` and error `name` only), falling back cleanly to L1 + upstream fetch.
- **Alternatives Considered:**
  - *Replacing `lru-cache` completely with Netlify Blobs:* Eliminates L1 memory, but adds a remote Blob read/write round-trip on every warm serverless hit and breaks zero-infrastructure local/CI execution without extra mock plumbing.
  - *Requiring external Redis credentials in production:* Stronger atomic `TTL`/`SCAN` semantics and cross-instance locking, but introduces external infrastructure provisioning and credentials when Netlify Blobs is already built into the deployment target.
- **Trade-offs & Consequences:**
  - Preserves zero-infrastructure local development (`npm run dev`), deterministic Jest tests, and offline Playwright E2E runs (`backingStore` remains `undefined` outside Netlify) whilst sharing cached upstream responses across Netlify serverless cold starts and concurrent instances.
  - Avoids extra Blob reads on hot warm-instance hits via L1 hydration with remaining TTL.
  - Does not provide distributed singleflight locking across simultaneous cold misses (two concurrent cold instances may each fetch the same key once before populating Blobs); adding Redis `SET NX` or an external lock remains a drop-in `CacheBackingStore` swap.
