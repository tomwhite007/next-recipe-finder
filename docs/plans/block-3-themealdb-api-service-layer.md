# Block 3: TheMealDB API Service Layer

**Source Plan:** `docs/Assessment-Plan.md` (Block 3, aligned with ADR-004 and ADR-005)  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes), [ADR-004](../DECISIONS.md#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication), [ADR-005](../DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis))  
**Requirements Covered:** `REQUIREMENTS.md` 1.5, 2.1, 2.3–2.5, 5.1–5.6, 6.1–6.3, 7.1–7.2, 8.1 (API service tests), General Must Haves (TypeScript)  
**Suggested Commit:** `feat(api): add resilient cached TheMealDB service with timeouts and error handling`

> **Follow-up Refinements:** Extended by [Block 3b](./block-3b-themealdb-api-contract-verification.md) (live contract verification & dynamic `1..N` ingredients) and [Block 3c](./block-3c-area-country-resolution-and-sort-trim.md) (`strArea`/`strCountry` resolution & trimmed meal-name sorting).

---

## Goal

Implement a typed, resilient, timeout-guarded server-side data access layer in `lib/services/mealdb.ts` wrapping TheMealDB API endpoints, composing Block 1's pure domain logic (`lib/domain/filters.ts`, `lib/domain/meal.ts`) and Block 2's `ServerCache` adapter (`lib/cache/serverCache.ts`), with comprehensive boundary-mocked unit tests in `lib/services/mealdb.test.ts`.

Ensure zero unhandled throws at the service boundary by returning discriminated-union `ServiceResult` values that cleanly separate empty results, invalid/missing IDs, and upstream, network, timeout, or configuration failures.

---

## Scope & Non-Goals

- **In scope:** Creating `lib/services/mealdb.ts` and co-located `lib/services/mealdb.test.ts` (per ADR-003). No new npm dependencies are required (`zod`, `lru-cache`, native Node 22+ `fetch`, and `AbortSignal.timeout` are already available).
- **Out of scope:** Modifying `lib/cache/serverCache.ts` or Block 1 domain modules; Next.js page routes, `getServerSideProps` wiring, and HTTP `Cache-Control` / `Netlify-CDN-Cache-Control` headers (Blocks 6–7); React UI components (Blocks 4–7); and the Playwright E2E `node:http` stub server (Block 8, though `MEALDB_API_BASE_URL` support is built here).

---

## Ordered Implementation Steps

### 1. Define service contracts, constants, and cache policy in `lib/services/mealdb.ts`
- Export policy constants and cache-key prefixes:
  - `DEFAULT_MEALDB_API_BASE_URL = "https://www.themealdb.com/api/json/v1/1"`
  - `DEFAULT_FETCH_TIMEOUT_MS = 8_000`
  - `METADATA_TTL_MS = 24 * 60 * 60 * 1000` (24h for `categories` and `areas`)
  - `QUERY_TTL_MS = 5 * 60 * 1000` (5m for `search`, `filter`, and `detail` hits)
  - `CACHE_KEY_PREFIXES` (`as const`):
    - `root: "mealdb:"`
    - `categories: "mealdb:categories"`
    - `areas: "mealdb:areas"`
    - `search: "mealdb:search:"`
    - `filterCategory: "mealdb:filter:category:"`
    - `filterArea: "mealdb:filter:area:"`
    - `detail: "mealdb:detail:"`
- Define public contracts (honouring `typescript-conventions.md` — `interface` for object shapes, `type` for unions, zero `any`):
  ```ts
  export type UpstreamErrorCode =
    | "TIMEOUT"
    | "NETWORK_ERROR"
    | "UPSTREAM_ERROR"
    | "INVALID_RESPONSE"
    | "CONFIG_ERROR";

  export type MealLookupErrorCode =
    | UpstreamErrorCode
    | "INVALID_ID"
    | "NOT_FOUND";

  export interface ServiceError<TCode extends string = UpstreamErrorCode> {
    code: TCode;
    message: string;
    status?: number;
  }

  export type ServiceResult<T, TCode extends string = UpstreamErrorCode> =
    | { ok: true; data: T }
    | { ok: false; error: ServiceError<TCode> };

  export interface MealDbServiceOptions {
    baseUrl?: string;
    timeoutMs?: number;
    cache?: ServerCache;
    fetchFn?: typeof fetch;
  }

  export interface SearchAndFilterInput {
    search?: string;
    categories?: readonly string[];
    areas?: readonly string[];
    availableCategories?: readonly string[];
    availableAreas?: readonly string[];
  }

  export interface SearchAndFilterResult {
    meals: MealCardDto[];
    appliedCategories: string[];
    appliedAreas: string[];
  }

  export interface MealDbService {
    getCategories(): Promise<ServiceResult<string[]>>;
    getAreas(): Promise<ServiceResult<string[]>>;
    searchAndFilterMeals(
      input: SearchAndFilterInput,
    ): Promise<ServiceResult<SearchAndFilterResult>>;
    getMealById(
      id: unknown,
    ): Promise<ServiceResult<MealDetailDto, MealLookupErrorCode>>;
    invalidateCache(prefix?: string): number;
    invalidateMeal(id: unknown): boolean;
  }
  ```
- Optional `availableCategories` / `availableAreas` on `SearchAndFilterInput` let Block 6 `pages/index.tsx` pass already-fetched metadata lists to avoid duplicate cold-cache requests, while standalone callers remain self-contained.
- Validate `timeoutMs` explicitly (`Number.isFinite(timeoutMs) && timeoutMs > 0`); throw `RangeError` on invalid programmer configuration.

### 2. Validate `MEALDB_API_BASE_URL` and implement timeout-guarded HTTP fetching
- Resolve `options.baseUrl ?? process.env.MEALDB_API_BASE_URL` lazily (per service creation or call, rather than capturing it once at module import time) and validate via Zod `safeParse`:
  - If unset or whitespace-only, default to `DEFAULT_MEALDB_API_BASE_URL`.
  - If non-empty, parse with `new URL(...)`, require `protocol === "https:" || protocol === "http:"` (supporting local `http://127.0.0.1:<port>/...` stub servers in Block 8), require empty `username` and `password`, and strip trailing slashes (`replace(/\/+$/, "")`).
  - If invalid, return `{ ok: false, error: { code: "CONFIG_ERROR", message: ... } }` rather than throwing an unhandled error or silently falling back to the live public API.
- Implement an internal `fetchMealDbJson(endpointPath)` helper:
  - Calls `fetchFn(`${baseUrl}/${endpointPath}`, { method: "GET", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) })` (Node 22 LTS compatible).
  - Maps `TimeoutError` / `AbortError` to `TIMEOUT`; other `fetch` rejections to `NETWORK_ERROR`; `!response.ok` to `UPSTREAM_ERROR` (attaching `status: response.status`); and invalid JSON bodies to `INVALID_RESPONSE`.
  - Throws a private `MealDbRequestError` inside `ServerCache.getOrSet` fetchers so `ServerCache` **never** caches upstream errors; outer service methods catch `MealDbRequestError` and return `{ ok: false, error }`.

### 3. Add defensive Zod payload parsers for TheMealDB endpoints
- Guard that the top-level JSON payload is a non-null plain object containing the `"meals"` key.
- **`list.php?c=list` and `list.php?a=list`** (aligned with ADR-005, leaner than `categories.php`):
  - If `meals === null`, treat as `[]` (never cached, via `shouldCache: (items) => items.length > 0`).
  - If `!Array.isArray(meals)`, fail with `INVALID_RESPONSE`.
  - Extract trimmed non-empty `strCategory` / `strArea` strings, deduplicate case-insensitively, and sort deterministically using `localeCompare(..., "en-GB", { sensitivity: "base" })`.
- **`filter.php?c=...` and `filter.php?a=...`:**
  - If `meals === null`, treat as `[]` (not cached). If `!Array.isArray(meals)`, fail with `INVALID_RESPONSE`.
  - Parse entries into `MealSummary[]`, requiring non-empty string `idMeal` and string `strMeal` and normalising nullable `strMealThumb` to `""`.
- **`search.php?s=...`:**
  - If `meals === null`, treat as `[]` (not cached). If `!Array.isArray(meals)`, fail with `INVALID_RESPONSE`.
  - Parse entries into full `Meal[]`, safely normalising nullable or omitted string fields (`strCategory`, `strArea`, `strInstructions`, `strMealThumb`, `strYoutube` -> `""`; `strTags` and `strIngredient1`–`20` / `strMeasure1`–`20` -> `string | null`) so `filterMeals` and `toMealDetailDto` never throw on quirky upstream records or minimal E2E stub fixtures.
- **`lookup.php?i=...`:**
  - Handle `{ meals: "Invalid ID" }` (`typeof payload.meals === "string"`) cleanly as an uncached `INVALID_ID` result (never a `500`).
  - Handle `payload.meals === null` or `[]` as an uncached `NOT_FOUND` result.
  - If `!Array.isArray(payload.meals)`, fail with `INVALID_RESPONSE`.
  - Parse `payload.meals[0]` into `Meal` and map immediately to `MealDetailDto` via `toMealDetailDto` before caching (5m TTL, `shouldCache: (entry) => entry.status === "found"`).

### 4. Implement `getCategories()`, `getAreas()`, and allowlist canonicalisation
- `getCategories()` calls `cache.getOrSet(CACHE_KEY_PREFIXES.categories, ..., { ttlMs: METADATA_TTL_MS, shouldCache: (list) => list.length > 0 })` against `list.php?c=list`.
- `getAreas()` calls `cache.getOrSet(CACHE_KEY_PREFIXES.areas, ..., { ttlMs: METADATA_TTL_MS, shouldCache: (list) => list.length > 0 })` against `list.php?a=list`.
- Add a private allowlist canonicalisation helper used by `searchAndFilterMeals`:
  - Only fetch `getCategories()` / `getAreas()` for filter groups that were actually requested (and not already supplied via `availableCategories` / `availableAreas`), running both in parallel via `Promise.all` when both are needed.
  - **Failure guard:** If `getCategories()` or `getAreas()` fails while that filter group was requested, immediately return `{ ok: false, error }`—never fall back to an empty allowlist that would falsely reject valid user filters during a metadata outage.
  - Map requested values case-insensitively to canonical TheMealDB casing, drop unrecognised values in mixed OR groups (preventing wasted `filter.php` calls and LRU cache pollution), and deduplicate while preserving first-seen order.
  - **Short-circuit zero-match groups:** If `requestedCategories.length > 0 && canonicalCategories.length === 0`, OR `requestedAreas.length > 0 && canonicalAreas.length === 0`, short-circuit immediately to `{ ok: true, data: { meals: [], appliedCategories: canonicalCategories, appliedAreas: canonicalAreas } }` with zero `search.php` or `filter.php` HTTP calls (preserving `hasActiveQuery = true` and the `"No meals found"` UX in Block 6).

### 5. Implement two-path `searchAndFilterMeals(...)` (ADR-004) and `getMealById(id)`
- **`searchAndFilterMeals(input)`:**
  - Normalise `search` (trimmed) and deduplicate `categories` / `areas` case-insensitively.
  - If no search and no filters are provided, return `{ ok: true, data: { meals: [], appliedCategories: [], appliedAreas: [] } }` with zero HTTP calls.
  - Run allowlist canonicalisation and zero-match short-circuiting when filters are requested.
  - **Path 1 (`search.length > 0`):** Fetch raw `Meal[]` via `search.php?s=${encodeURIComponent(search)}` cached under `${CACHE_KEY_PREFIXES.search}${search.toLowerCase()}` (5m TTL, `shouldCache: (items) => items.length > 0`). Filter in memory using Block 1's `filterMeals(rawMeals, { categories: canonicalCategories, areas: canonicalAreas })`, sort deterministically with `sortMealsByName`, and map via `toMealCardDto`. Zero `filter.php` or `lookup.php` calls.
  - **Path 2 (`search.length === 0`, filter-only):** Fan out in parallel (`Promise.all` over `ServiceResult`-returning helpers, so all sibling requests settle cleanly and successful responses still populate the cache) to `filter.php?c=${encodeURIComponent(category)}` (key `${CACHE_KEY_PREFIXES.filterCategory}${category.toLowerCase()}`) and `filter.php?a=${encodeURIComponent(area)}` (key `${CACHE_KEY_PREFIXES.filterArea}${area.toLowerCase()}`), each with 5m TTL and `shouldCache: (items) => items.length > 0`. Fail closed if any upstream call returns `{ ok: false, error }` (never serve misleading partial OR/AND results). Otherwise combine via `combineFilteredMealLists({ categoryLists, areaLists })`, sort via `sortMealsByName`, and map via `toMealCardDto`. Zero N+1 `lookup.php` calls.
- **`getMealById(rawId)`:**
  - Validate via Block 1's `parseMealId(rawId)` first; return `{ ok: false, error: { code: "INVALID_ID", message: "Invalid meal ID." } }` immediately with zero HTTP or cache activity on failure.
  - Fetch `lookup.php?i=${encodeURIComponent(validId)}` via `cache.getOrSet(`${CACHE_KEY_PREFIXES.detail}${validId}`, ..., { ttlMs: QUERY_TTL_MS, shouldCache: (entry) => entry.status === "found" })`, mapping internal lookup outcomes to `ServiceResult<MealDetailDto, MealLookupErrorCode>`.

### 6. Expose factory, top-level convenience functions, and cache invalidation helpers
- Export `createMealDbService(options?: MealDbServiceOptions): MealDbService`, defaulting `cache` to `getServerCache()`, `fetchFn` to `globalThis.fetch`, and `timeoutMs` to `DEFAULT_FETCH_TIMEOUT_MS`.
- Include `invalidateCache(prefix?: string): number` (defaulting to `CACHE_KEY_PREFIXES.root` `"mealdb:"` so full MealDB resets never wipe unrelated keys) and `invalidateMeal(id: unknown): boolean` (validating with `parseMealId` and removing `mealdb:detail:${id}`).
- Export top-level convenience functions `getCategories`, `getAreas`, `searchAndFilterMeals`, `getMealById`, `invalidateMealDbCache`, and `invalidateMealById` (each accepting optional `MealDbServiceOptions` and delegating to `createMealDbService(options)`).

### 7. Write deterministic boundary-mocked unit tests in `lib/services/mealdb.test.ts`
- Add `/** @jest-environment node */` at line 1 (per ADR-003 and `engineering-standards.md`).
- Inject isolated `new ServerCache()` instances (paired with Jest fake timers for TTL tests) and typed mock `fetchFn` implementations via `createMealDbService(...)`—zero real network calls and zero global `fetch` monkeypatching (restoring `process.env.MEALDB_API_BASE_URL` cleanly in `afterEach`).
- Cover all behaviours and failure modes:
  - **`getCategories()` & `getAreas()`:** Happy path + UK English deterministic sort, 24h cache hit and expiry, empty/`null` lists not cached, and HTTP/network/timeout/malformed-JSON/non-array error results not cached.
  - **`searchAndFilterMeals`:**
    - Empty query short-circuit (0 HTTP calls).
    - Search-only path (`search.php`, case-insensitive cache-key reuse, `meals: null` -> `[]` uncached, minimal `MealCardDto` output).
    - Search + filters path (single `search.php` + in-memory OR/AND `filterMeals`, canonicalised `appliedCategories` / `appliedAreas`, 0 `filter.php` or `lookup.php` calls).
    - Filter-only path (parallel `filter.php` OR/AND/deduplication, deterministic sort, 0 `lookup.php` calls, shared filter cache reuse across queries, and fail-closed behaviour on partial upstream failure).
    - Allowlist canonicalisation: mixed valid + invalid OR group drops unrecognised values without an HTTP call or cache entry; zero-match requested group (`?category=yyy&area=xxx`, `?category=yyy&area=Italian`, `?search=chicken&category=yyy`) short-circuits with 0 search/filter HTTP calls; metadata fetch failure surfaces as an upstream error rather than falsely invalidating valid filters; optional `availableCategories` / `availableAreas` skips redundant metadata calls.
  - **`getMealById`:** Valid ID happy path + 5m cache hit + DTO parsing (zero `undefined` fields); malformed ID (`"5309988xxx"`, `""`, non-string, >20 digits) returns `INVALID_ID` with 0 HTTP calls; `{ meals: "Invalid ID" }` returns `INVALID_ID` uncached; `{ meals: null }` / `{ meals: [] }` returns `NOT_FOUND` uncached; network, timeout, non-2xx, and invalid JSON responses return `UpstreamErrorCode` uncached.
  - **Environment & resilience:** `MEALDB_API_BASE_URL` default, local `http://127.0.0.1:...` override + trailing-slash trimming, invalid or credentialed `MEALDB_API_BASE_URL` returning `CONFIG_ERROR` without throwing or hitting the live API, `AbortSignal` passed to every `fetchFn` call, and `TimeoutError` / `AbortError` mapped to `TIMEOUT`.
  - **Cache invalidation:** `invalidateCache()` clears only `mealdb:*` keys, `invalidateCache(CACHE_KEY_PREFIXES.filterCategory)` clears only category filter keys, and `invalidateMeal(id)` removes a single detail entry.

---

## Pitfalls & Guardrails

1. **`{ meals: "Invalid ID" }` non-array payload:** Always guard `typeof payload.meals === "string"` and `Array.isArray(payload.meals)` before indexing so malformed IDs on `/meals/[id]` never throw a `500`.
2. **Metadata outage false-invalidation hazard:** If `getCategories()` or `getAreas()` fails while filters are requested, surface `{ ok: false, error }`—never fall back to an empty allowlist that silently rejects valid filters.
3. **Partial fan-out failure in filter-only queries:** Never swallow a single failed `filter.php` request and return partial OR/AND results; await all `ServiceResult` promises and fail closed on any error.
4. **Never cache upstream errors or negative results:** Keep error throwing inside `getOrSet` fetchers (caught outside) and pass `shouldCache` to skip caching empty lists, `NOT_FOUND`, and `INVALID_ID`.
5. **Nullable upstream `Meal` fields vs. `filterMeals`:** Normalise nullable or missing `strCategory`, `strArea`, `strMealThumb`, and ingredient fields at the service boundary so downstream `.trim()` calls in `lib/domain/filters.ts` never throw `TypeError`.
6. **Cache raw `Meal[]` on `search.php` (not `MealCardDto[]`):** `search.php?s=<query>` entries are reused across different category/area filter combinations, so raw `Meal[]` must be cached before `filterMeals` runs; `lookup.php` can cache the final `MealDetailDto` directly.
7. **Dynamic `MEALDB_API_BASE_URL` resolution & strict validation:** Read `process.env.MEALDB_API_BASE_URL` dynamically (supporting `http://127.0.0.1` for Block 8 stubs), reject malformed URLs with `CONFIG_ERROR` rather than silently falling back to live `www.themealdb.com`, and never import `lru-cache` directly in `lib/services/mealdb.ts` (per ADR-005).
8. **Node 22 LTS parity:** Use standard `AbortSignal.timeout(ms)` and avoid Node >22-only APIs.

---

## Verification Checklist (Standing Gate)

Run all four checks explicitly (Next.js 16 `next build` no longer runs ESLint):
- [ ] `npm run lint` — 0 warnings/errors.
- [ ] `npm run typecheck` (`tsc --noEmit`) — 0 errors.
- [ ] `npm test` — all existing tests plus `lib/services/mealdb.test.ts` pass deterministically with zero live network calls.
- [ ] `npm run build` — production build succeeds cleanly.
- [ ] `git status` — confirms only `lib/services/mealdb.ts` and `lib/services/mealdb.test.ts` are added/modified (and no extra dependencies are added).
