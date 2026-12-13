# Block 1: Pure Domain Logic, Zod Schemas & URL Utilities

**Source Plan:** `docs/Assessment-Plan.md` (Block 1)  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-002](../DECISIONS.md#adr-002-unified-get-form-via-html5-form-attribute), [ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes), [ADR-004](../DECISIONS.md#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication))  
**Requirements Covered:** `REQUIREMENTS.md` 2.3–2.5, 4.1–4.7, 5.4–5.6, 7.2, General Must Haves (TypeScript)  
**Suggested Commit:** `feat(domain): add query validation, filter algebra, pagination, and meal parsers`

> **Follow-up Refinements:** Extended by [Block 3b](./block-3b-themealdb-api-contract-verification.md) (live contract verification & dynamic `1..N` ingredients) and [Block 3c](./block-3c-area-country-resolution-and-sort-trim.md) (`strArea`/`strCountry` resolution & trimmed meal-name sorting).

---

## Goal

Build a 100% pure, framework-free domain layer ("Functional Core") for URL query validation and normalisation, OR-within-type / AND-across-type filter algebra, pagination slicing and clamping, safe meal parsing and minimal DTO mapping, and clean URL generation—fully unit-tested with zero mocks.

---

## Scope & Non-Goals

- **In scope:** Installing `zod`, pure modules under `lib/schemas/`, `lib/domain/`, and `lib/utils.ts`, plus co-located unit tests (`*.test.ts`).
- **Out of scope:** Server caching (Block 2), HTTP `fetch` / TheMealDB service and `MEALDB_API_BASE_URL` environment validation (Block 3), React component updates (`SearchBar`, `ActiveFilters`, `Pagination`, `MealCard` — Blocks 5–6), and route wiring (Blocks 6–7).

---

## Ordered Implementation Steps

### 1. Install `zod` and verify toolchain compatibility
- Install `zod` via `npm install zod` (respecting `.npmrc` `save-exact=true`).
- Confirm clean resolution with `typescript@6.0.3`, `eslint@10.16.0`, and `jest@30.5.2` (no peer-dependency conflicts).

### 2. Create URL query parsing and validation in `lib/schemas/query.ts` + `lib/schemas/query.test.ts`
- Export `MAX_SEARCH_LENGTH = 200`, `MAX_FILTER_VALUES = 50`, `MAX_FILTER_VALUE_LENGTH = 100`, and `interface ParsedSearchParams`:
  ```ts
  export interface ParsedSearchParams {
    search: string;
    categories: string[];
    areas: string[];
    page: number;
    hasActiveQuery: boolean;
  }
  ```
- Build a concise Zod schema using `safeParse` (never throwing on untrusted `ParsedUrlQuery` / `Record<string, string | string[] | undefined>` inputs):
  - `search`: take the first string if an array is supplied, trim whitespace, truncate to `MAX_SEARCH_LENGTH`, and default to `""` (handles ADR-002's empty `search=` emitted by no-JS filter submissions).
  - `category` -> `categories` and `area` -> `areas`: coerce `string | string[] | undefined` into `string[]`, trim each entry, discard blank entries and entries exceeding `MAX_FILTER_VALUE_LENGTH`, deduplicate case-insensitively while preserving first-seen order and casing, and cap at `MAX_FILTER_VALUES` (bounding worst-case fan-out before Block 3's allowlist canonicalisation).
  - `page`: take the first string if an array is supplied, trim, require strict digits (`/^\d+$/`) and `Number.isSafeInteger(n) && n >= 1`; otherwise fall back gracefully to `1` (rejecting `"0"`, `"-5"`, `"1.5"`, `"2abc"`, `"abc"`, and overflow values).
  - Derive `hasActiveQuery = search.length > 0 || categories.length > 0 || areas.length > 0`.
- Export `parseSearchParams(rawQuery: Record<string, string | string[] | undefined>): ParsedSearchParams`.
- **Unit tests (`lib/schemas/query.test.ts` with `/** @jest-environment node */`):**
  - Cover empty query, whitespace-only `search=`, array `search`, length cap at `MAX_SEARCH_LENGTH`, single vs. repeated `category`/`area`, case-insensitive deduplication, blank items, entries exceeding `MAX_FILTER_VALUE_LENGTH`, arrays capped at `MAX_FILTER_VALUES`, valid/invalid/zero/negative/float/alphanumeric/overflow `page` values, and `hasActiveQuery` transitions.

### 3. Create pure OR/AND filter algebra in `lib/domain/filters.ts` + `lib/domain/filters.test.ts`
- Export `interface MealFilterCriteria` (`{ categories: readonly string[]; areas: readonly string[] }`) and `interface CombineMealListsOptions<T>` (`{ categoryLists: readonly (readonly T[])[]; areaLists: readonly (readonly T[])[] }`).
- Keep `unionMealLists` and `intersectMealLists` as private (unexported) helpers inside `lib/domain/filters.ts` that enforce `idMeal` uniqueness via `Set<string>` and preserve first-seen order (per ADR-004).
- Export 3 pure functions:
  - `combineFilteredMealLists<T extends Pick<MealSummary, "idMeal">>(options: CombineMealListsOptions<T>): T[]` — combines parallel `filter.php` results using the private `unionMealLists` and `intersectMealLists` helpers:
    - Both `categoryLists` and `areaLists` empty -> `[]`.
    - Only `categoryLists` non-empty -> `unionMealLists(categoryLists)`.
    - Only `areaLists` non-empty -> `unionMealLists(areaLists)`.
    - Both non-empty -> `intersectMealLists(unionMealLists(categoryLists), unionMealLists(areaLists))`.
    - **Explicit boundary rule:** check `categoryLists.length > 0` / `areaLists.length > 0` (whether the filter group was requested), **not** whether the resulting union is non-empty, so an unmatched category (`categoryLists: [[]]`) combined with a valid area yields `[]` rather than returning all meals from the area.
  - `filterMeals(meals: readonly Meal[], criteria: MealFilterCriteria): Meal[]` — plain in-memory `.filter(...)` for the single-response `search.php` + filters path: OR within `categories`, OR within `areas`, AND across both (case-insensitive trimmed matching on `strCategory`/`strArea`), without redundant meal deduplication (per ADR-004).
  - `sortMealsByName<T extends Pick<MealSummary, "idMeal" | "strMeal">>(meals: readonly T[]): T[]` — pure non-mutating deterministic sort using `localeCompare(..., "en-GB", { sensitivity: "base" })` with an `idMeal` tie-breaker.
- **Unit tests (`lib/domain/filters.test.ts` with `/** @jest-environment node */`):**
  - Test all cases through the 3 public exports: OR/union deduplication (overlapping lists preserving first-seen order), AND/intersection, empty inputs, single-group and cross-group OR/AND (e.g. `(Beef OR Chicken) AND Italian`), empty-result filter group intersected with a non-empty group (`[[]]` + `[[m1]]` -> `[]`), case-insensitive `filterMeals` (including empty criteria), and deterministic `sortMealsByName` sorting.

### 4. Create pagination slicing & clamping in `lib/domain/pagination.ts` + `lib/domain/pagination.test.ts`
- Export `DEFAULT_PAGE_SIZE = 12` (Req 4.2) and `interface PaginatedResult<T>`:
  ```ts
  export interface PaginatedResult<T> {
    items: T[];
    totalItems: number;
    currentPage: number;
    totalPages: number;
  }
  ```
- Leave `getPageNumbers` private inside `components/Pagination.tsx` (do not extract `PaginationToken` or `getPaginationRange`).
- Export `paginateItems<T>(items: readonly T[], requestedPage: number, pageSize = DEFAULT_PAGE_SIZE): PaginatedResult<T>`:
  - Throw `RangeError` if `pageSize` is not a positive integer (`!Number.isInteger(pageSize) || pageSize < 1`).
  - For `items.length === 0`: return `{ items: [], totalItems: 0, currentPage: 1, totalPages: 0 }`.
  - For `items.length > 0`: compute `totalPages = Math.ceil(items.length / pageSize)`, clamp `requestedPage` (non-integer / `NaN` / `< 1` -> `1`; `> totalPages` -> `totalPages`), and slice `(currentPage - 1) * pageSize` to `start + pageSize`.
- **Unit tests (`lib/domain/pagination.test.ts` with `/** @jest-environment node */`):**
  - Cover 0 items, exact boundary counts (1, 12, 13, 24, 25), first/middle/last pages, out-of-range high/low/zero/negative/`NaN`/float page numbers clamping cleanly, and invalid `pageSize` throwing `RangeError`.

### 5. Create meal parsers, security allowlists & minimal DTOs in `lib/domain/meal.ts` + `lib/domain/meal.test.ts`
- Export `interface MealCardDto` (`id`, `name`, `thumbnail: string | null`, `category: string | null`, `area: string | null`) and `interface MealDetailDto` (`id`, `name`, `category: string | null`, `area: string | null`, `thumbnail: string | null`, `instructions: string[]`, `ingredients: Ingredient[]`, `tags: string[]`, `youtubeUrl: string | null`). All optional fields must use `null` (never `undefined`) for Next.js `getServerSideProps` JSON serialisation safety and minimal `__NEXT_DATA__` payloads.
- Export 3 pure functions:
  - `parseMealId(raw: unknown): string | null` — validates `/^\d{1,20}$/` (rejecting arrays, whitespace, non-numeric suffixes such as `"5309988xxx"`, and negative numbers), covering both route params and service calls.
  - `toMealCardDto(meal: Meal | MealSummary): MealCardDto`
  - `toMealDetailDto(meal: Meal): MealDetailDto`
- Keep `parseIngredients`, `parseTags`, `parseInstructions`, `safeYoutubeUrl`, and `safeMealThumbUrl` as private (unexported) helpers inside `lib/domain/meal.ts`:
  - `parseIngredients(meal: Meal): Ingredient[]` — iterates over a typed `readonly` tuple of the 20 `[ingredientKey, measureKey]` key pairs (zero `any`, zero unsafe casts), trims both strings, skips entries where the trimmed ingredient is empty or `null`, and normalises `null`/blank measures to `""`.
  - `parseTags(rawTags: string | null | undefined): string[]` — splits on commas, trims, removes empties, and deduplicates case-insensitively while preserving first-seen order and casing.
  - `parseInstructions(rawInstructions: string | null | undefined): string[]` — splits on `/\r?\n/`, trims each line, drops blank lines and standalone step-header lines matching `/^(?:step\s*\d+\s*[:.-]?|\d+\s*[.):-])$/i`, strips redundant leading step prefixes matching `/^(?:step\s*)?\d+\s*[.):-]\s+/i`, and drops any line that becomes empty after stripping—preventing `"1. 1. Preheat..."` or `"1. STEP 1"` double-numbering when Block 7 renders `<ol>`.
  - `safeYoutubeUrl(rawUrl: string | null | undefined): string | null` — parses via `new URL`, requires `protocol === "https:"`, empty `username`/`password`, and hostname strictly in `youtube.com`, `www.youtube.com`, `m.youtube.com`, or `youtu.be`.
  - `safeMealThumbUrl(rawUrl: string | null | undefined): string | null` — allows either:
    1. Remote TheMealDB URLs matching `next.config.ts` (`https:` protocol, hostname `www.themealdb.com`, `pathname.startsWith("/images/")`, no `..` traversal segments, no `username`/`password`), or
    2. Safe relative local asset paths (`/images/...` matching `/^\/images\/[a-zA-Z0-9._/-]+$/` with no `..` and no `//`) to support Block 8 E2E `/public/images/*` fixtures without relaxing production `next.config.ts`.
- **Unit tests (`lib/domain/meal.test.ts` with `/** @jest-environment node */`):**
  - Test `parseMealId` directly (`"53099"`, `"5309988xxx"`, `""`, arrays, whitespace, >20 digits, negative numbers).
  - Test all parsing and security edge cases through `toMealCardDto` and `toMealDetailDto`: ingredients across 1–20 bounds (`null` values, blanks, whitespace-only, measure without ingredient, ingredient without measure), tags (`null`, empty, duplicate casings, stray commas), instructions (`\r\n`, blank lines, single paragraph, `"1. Preheat..."`, `"2) Mix..."`, standalone `"STEP 1"` / `"Step 2:"` header lines, `"STEP 1: Chop..."`), `youtubeUrl` allowlist vs `http:`, `javascript:`, `data:`, `evil-youtube.com`, `youtube.com.evil.com`, embedded credentials, `thumbnail` allowlist (valid TheMealDB URL, valid local `/images/...` path, path traversal `/images/../secret`, `//evil.com`, `http:`, foreign host), and `Meal` vs `MealSummary` DTO mapping (verifying zero `undefined` values).

### 6. Refine URL utilities in `lib/utils.ts` + add `lib/utils.test.ts`
- Export `interface BuildFilterUrlOptions` (`categories?: readonly string[]`, `areas?: readonly string[]`, `searchQuery?: string`, `page?: number`) — keeping backwards compatibility with existing `components/ActiveFilters.tsx` and `components/Pagination.tsx` call sites.
- Update `buildFilterUrl(options: BuildFilterUrlOptions): string`:
  - Trim `searchQuery`; omit if empty.
  - Trim and omit blank entries from `categories` and `areas` before appending repeated `category` / `area` params (avoiding redundant deduplication since `parseSearchParams` already deduplicates).
  - Omit `page` when `page === undefined || !Number.isInteger(page) || page <= 1`; include `page` only when `page > 1`.
  - Return `"/"` (no trailing `?`) when `params.toString()` is empty; otherwise `/?${params.toString()}`.
- Keep `removeFromArray<T>(array: readonly T[], item: T): T[]`.
- Add `getSafeReturnPath(raw: string | string[] | undefined): string`:
  - Accept a single string starting strictly with `"/"` (and never `"//"`, `"/\\"`, control characters, or non-root paths such as `"/meals/123"`).
  - Validate `"/"` or `"/?..."` by parsing the query string through `parseSearchParams` and rebuilding via `buildFilterUrl` (preventing open redirects and canonicalising parameters); fall back to `"/"` on any invalid or untrusted input.
- **Unit tests (`lib/utils.test.ts` with `/** @jest-environment node */`):**
  - Cover empty options -> `"/"`, `page: 1` / `page: 0` / `page: -1` / `page: 1.5` omitted, `page: 2` included, whitespace `searchQuery`, multiple/blank categories and areas, `removeFromArray` immutability, and `getSafeReturnPath` (valid `/?search=...`, open-redirect attempts `//evil.com`, `/\evil.com`, `https://evil.com`, `javascript:alert(1)`, non-root path `/meals/52772`, and `/?page=1` canonicalised to `"/"`).

---

## Pitfalls & Guardrails

1. **`categoryLists: [[]]` empty-group trap:** Distinguish "no categories selected" (`categoryLists.length === 0`) from "selected categories returned 0 meals" (`categoryLists: [[]]`) so AND intersection does not silently widen results.
2. **Open-redirect bypasses:** Never rely on `raw.startsWith("/")` alone—block `//evil.com`, `/\evil.com`, and arbitrary paths by canonicalising `/?...` through `parseSearchParams` + `buildFilterUrl`.
3. **Next.js `getServerSideProps` `undefined` crash:** DTOs must emit `null` rather than `undefined` for absent optional fields so `__NEXT_DATA__` serialises cleanly.
4. **Block 8 E2E local image compatibility:** The internal `safeMealThumbUrl` helper in `lib/domain/meal.ts` must permit clean local `/images/...` paths alongside `https://www.themealdb.com/images/...` so Block 8's offline stub fixtures work without adding `localhost` to `next.config.ts`.
5. **ESLint `consistent-type-definitions` & `strict: true`:** Define object shapes with `interface` (reserving `type` for unions, utility types, or `z.infer<...>`) and avoid `any` or loose indexed string casts when reading `strIngredient1`–`20` / `strMeasure1`–`20`.
6. **Existing starter components remain intact:** Do not modify starter components in Block 1; ensure `buildFilterUrl` and `removeFromArray` stay backwards-compatible with `components/ActiveFilters.tsx` and `components/Pagination.tsx`.
7. **Filter param bounds (`MAX_FILTER_VALUES = 50`, `MAX_FILTER_VALUE_LENGTH = 100`):** Cap array length and reject oversized filter strings in `lib/schemas/query.ts` to bound worst-case fan-out even before Block 3's service-level allowlist canonicalisation.
8. **Instruction step-prefix normalisation:** TheMealDB `strInstructions` frequently embeds `"1. "` / `"STEP 1"` prefixes; strip redundant step markers in `lib/domain/meal.ts`'s internal `parseInstructions` helper so Block 7 `<ol>` rendering never double-numbers.

---

## Verification Checklist (Standing Gate)

Run all four checks explicitly (Next.js 16 `next build` no longer runs ESLint):
- [ ] `npm run lint` — 0 warnings/errors.
- [ ] `npm run typecheck` (`tsc --noEmit`) — 0 errors.
- [ ] `npm test` — all existing tests plus all 5 new pure unit test suites (`lib/schemas/query.test.ts`, `lib/domain/filters.test.ts`, `lib/domain/pagination.test.ts`, `lib/domain/meal.test.ts`, `lib/utils.test.ts`) pass with zero mocks.
- [ ] `npm run build` — production build succeeds cleanly.
- [ ] `git status` — confirms only intended Block 1 files and `package.json` / `package-lock.json` (`zod`) are changed.
