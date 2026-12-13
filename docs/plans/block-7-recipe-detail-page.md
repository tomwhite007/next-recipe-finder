# Block 7: Recipe Detail Page (`/meals/[id]`)

**Source Plan:** `docs/Assessment-Plan.md` (Block 7)  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-001](../DECISIONS.md#adr-001-standardise-on-a-light-only-palette), [ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes), [ADR-005](../DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis))  
**Requirements Covered:** `REQUIREMENTS.md` 5.1–5.7, 6.1–6.3 (HTTP/CDN and service caching), 7.1–7.2, 8.1 (component and SSR page tests), General Must Haves (TypeScript, `getServerSideProps` SSR, progressive enhancement, clean structure), Bonus Points (WCAG 2.2 AA accessibility, semantic HTML, graceful JS enhancements)  
**Suggested Commit:** `feat(detail): add SSR recipe detail page with ingredients, instructions, and error handling`

---

## Goal

Build the SSR recipe detail route at `pages/meals/[id].tsx` backed by a focused `components/MealDetail.tsx` presentation component, displaying the `preload` full-size meal image, meal name, category/area/tag metadata, structured dynamic `1..N` ingredients and measurements, step-by-step instructions, validated YouTube tutorial link, and progressive back navigation (`getSafeReturnPath`), whilst handling invalid/non-existent meal IDs (`404`) and upstream/network failures (`503`) cleanly without crashing SSR, plus full Node `getServerSideProps` and RTL test coverage (per ADR-003).

---

## Already Completed in Previous Blocks

- **`lib/domain/meal.ts` (Blocks 1, 3b, 3c):**
  - `MealDetailDto` (`{ id, name, category: string | null, area: string | null, thumbnail: string | null, instructions: string[], ingredients: Ingredient[], tags: string[], youtubeUrl: string | null }`).
  - `parseMealId(raw)` validating route and service identifiers against `/^\d{1,20}$/`.
  - `toMealDetailDto(meal)` mapping dynamic `1..N` `strIngredient*`/`strMeasure*` fields, applying `strArea ?? strCountry` fallback, stripping standalone `"STEP N"` / `"N."` headers and redundant leading `"1. "` / `"STEP 1: "` prefixes in `parseInstructions`, deduplicating comma-separated `strTags`, and allowlisting `safeYoutubeUrl` (`https:` + strict YouTube hostnames) and `safeMealThumbUrl`.
- **`lib/utils.ts` (Block 1):** `getSafeReturnPath(raw)` validating and canonicalising untrusted `from` query params to `"/"` or `"/?..."` whilst rejecting open-redirect attempts (`//`, `/\`, control characters, external URLs, and non-root paths).
- **`lib/services/mealdb.ts` (Blocks 3, 3b, 3c):** Cached `getMealById(id)` returning `ServiceResult<MealDetailDto, MealLookupErrorCode>` (`"INVALID_ID" | "NOT_FOUND" | UpstreamErrorCode`), short-circuiting invalid IDs before HTTP I/O, guarding non-array `{ meals: "Invalid ID" }` and `{ meals: null }` payloads cleanly, caching found meals under `mealdb:detail:<id>` for `QUERY_TTL_MS` (5 minutes), and never caching upstream errors or missing IDs.
- **`components/layout/Layout.tsx` & `components/ui/ErrorView.tsx` (Block 4):** Shared accessible page shell (including route-transition `aria-busy` on `<main id="main-content">`) and reusable light-only error card primitive.
- **`components/ui/ErrorBanner.tsx` & `components/MealCard.tsx` (Block 6):** Progressive retryable `ErrorBanner` (`<Link>` + `router.replace` on click, native `GET` without JS), and `MealCard` already propagating `?from=${encodeURIComponent(returnPath)}` on links to `/meals/[id]`.

---

## Scope & Non-Goals

- **In scope:**
  - Making small, backwards-compatible prop extensions to `components/ui/ErrorView.tsx` (optional `backHref` / `backLabel`) and `components/ui/ErrorBanner.tsx` (optional `headingLevel` / `resetLabel`) so `/meals/[id]` not-found and error states preserve a single `<h1>` and progressive `returnPath` navigation with zero duplicated JSX.
  - Updating `components/ui/ErrorView.test.tsx` and `components/ui/ErrorBanner.test.tsx` to cover the new optional props.
  - Creating `components/MealDetail.tsx` + co-located `components/MealDetail.test.tsx`.
  - Creating `pages/meals/[id].tsx` (`MealDetailPageProps`, `getServerSideProps`, HTTP status & cache headers, `<Head>` metadata, and `found` / `not_found` / `error` state rendering).
  - Adding route tests under `tests/pages/meals/` (per ADR-003—never inside `pages/`):
    - `tests/pages/meals/[id].ssr.test.ts` (`/** @jest-environment node */`) covering `getServerSideProps`, `parseMealId` / `INVALID_ID`, `NOT_FOUND`, upstream failures, `getSafeReturnPath` sanitisation, `res.statusCode` (`404` / `503`), `Cache-Control` / `Netlify-CDN-Cache-Control` headers, and strict JSON serialisation safety.
    - `tests/pages/meals/[id].test.tsx` (`jsdom`) covering full page rendering across `found`, `not_found` (`not_found` and `invalid_id`), and `error` states.
  - Completing a quick manual visual/no-JS check of `/meals/[id]` across desktop (`lg+`) and mobile (`320px`) viewports (valid meal, missing optional fields, invalid/non-existent IDs, and back link state preservation).
  - Zero new npm dependencies.
- **Out of scope:**
  - Comprehensive `README.md` documentation pass and full site-wide manual accessibility audit (Block 7b).
  - Playwright E2E, `javaScriptEnabled: false` automated checks, and `@axe-core/playwright` audits (Block 8).
  - Netlify deployment config (`netlify.toml`) and optional CI workflow (Block 9).

---

## Ordered Implementation Steps

### 1. Extend `components/ui/ErrorView.tsx` and `components/ui/ErrorBanner.tsx` (Backwards-Compatible)
- **`components/ui/ErrorView.tsx`:**
  - Add two optional props to `ErrorViewProps` (keeping existing callers `pages/404.tsx` and `pages/_error.tsx` unchanged):
    ```ts
    export interface ErrorViewProps {
      statusCode?: number;
      title: string;
      message: string;
      backHref?: string;
      backLabel?: string;
    }
    ```
    Defaulting `backHref = "/"` and `backLabel = "Back to Home"`.
  - Use `backHref` and `backLabel` on the primary `<Link>` CTA so `/meals/[id]` not-found states can link cleanly back to a preserved search/filter `returnPath` without duplicating error-card styling.
- **`components/ui/ErrorBanner.tsx`:**
  - Add two optional props to `ErrorBannerProps` (keeping `pages/index.tsx` unchanged):
    ```ts
    export interface ErrorBannerProps {
      title?: string;
      message: string;
      retryHref?: string;
      resetHref?: string;
      resetLabel?: string;
      headingLevel?: "h1" | "h2";
    }
    ```
    Defaulting `resetLabel = "Clear search and filters"` and `headingLevel = "h2"`.
  - Render `const HeadingTag = headingLevel;` with matching heading scale (`text-2xl font-bold` when `"h1"`, `text-lg font-semibold` when `"h2"`) so `/meals/[id]` upstream error states maintain a single `<h1>` per page with zero skipped heading levels.

### 2. Create `components/MealDetail.tsx` (Semantic Recipe Presentation, LCP `preload`, A11y & `forced-colors`)
- Export `export interface MealDetailProps` (honouring `typescript-conventions.md`):
  ```ts
  export interface MealDetailProps {
    meal: MealDetailDto;
    returnPath: string;
  }
  ```
- Structure `<article className="max-w-4xl mx-auto space-y-6">` with clean semantic regions and `320px` / 400% zoom reflow hygiene:
  1. **Back navigation (`<nav aria-label="Breadcrumb">` or top link bar):**
     - Render a progressive `<Link href={returnPath} className="inline-flex items-center gap-2 min-h-11 px-3 py-2 -ml-3 rounded-lg text-sm font-medium text-blue-700 hover:text-blue-800 hover:bg-blue-50 transition-colors">` with `<span aria-hidden="true">←</span>` and visible text `{returnPath === "/" ? "Back to search" : "Back to search results"}` (always a real `<Link>`, never `history.back()`, so it works without JS and never exits the app on direct/new-tab visits).
  2. **Hero header card (`<header className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">`):**
     - **Full-size hero image (Next.js 16 LCP hygiene):**
       - When `meal.thumbnail !== null`: render `<div className="relative aspect-[16/10] sm:aspect-[16/9] w-full bg-gray-100"><Image src={meal.thumbnail} alt={meal.name} fill preload sizes="(max-width: 1023px) 100vw, 896px" className="object-cover" /></div>`. Use Next.js 16 `preload` (never deprecated `priority`).
       - When `meal.thumbnail === null`: render a uniform-aspect muted placeholder (`aria-hidden="true"`, `"No image available"`) so layout geometry stays stable (zero CLS) and `next/image` never receives `null`.
     - **Title & metadata badges:**
       - Single page `<h1>` (`className="text-2xl sm:text-3xl lg:text-4xl font-bold text-gray-900"`): `{meal.name}`.
       - Category and Area badges (rendered only when non-null; `meal.area` already incorporates `strArea ?? strCountry` fallback from `toMealDetailDto`):
         - Category: `bg-blue-100 text-blue-900 border border-transparent px-3 py-1 rounded text-sm font-medium` (with `<span className="sr-only">Category: </span>` or clean inline label).
         - Area: `bg-green-100 text-green-900 border border-transparent px-3 py-1 rounded text-sm font-medium`.
       - Optional tags (`meal.tags.length > 0`): render `<ul aria-label="Recipe tags" className="mt-4 flex flex-wrap gap-2">` with `<li>` pills (`bg-gray-100 text-gray-800 border border-transparent px-2.5 py-0.5 rounded-full text-xs sm:text-sm font-medium`) for WCAG AA contrast and `forced-colors` hygiene.
  3. **Ingredients section (`<section aria-labelledby="ingredients-heading" className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">`):**
     - `<h2 id="ingredients-heading" className="text-xl font-semibold text-gray-900 mb-4">Ingredients</h2>`.
     - When `meal.ingredients.length > 0`: render `<ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5">` where each `<li>` uses `flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-gray-100 pb-2 text-sm sm:text-base` showing `<span className="font-medium text-gray-900">{item.ingredient}</span>` and, only when `item.measure.length > 0`, `<span className="text-gray-700">{item.measure}</span>` (handling empty measurements gracefully with no trailing punctuation or dangling dashes).
     - When `meal.ingredients.length === 0`: render `<p className="text-gray-600">No ingredients listed for this recipe.</p>`.
  4. **Instructions section (`<section aria-labelledby="instructions-heading" className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">`):**
     - `<h2 id="instructions-heading" className="text-xl font-semibold text-gray-900 mb-4">Instructions</h2>`.
     - When `meal.instructions.length > 1`: render `<ol className="space-y-4 list-decimal list-outside pl-5 text-gray-800 leading-relaxed">` with `<li>` per step (safe against double-numbering via Block 1's `parseInstructions`).
     - When `meal.instructions.length === 1`: render `<p className="text-gray-800 leading-relaxed">{meal.instructions[0]}</p>` (avoiding a single-item `<ol>`).
     - When `meal.instructions.length === 0`: render `<p className="text-gray-600">No cooking instructions available for this recipe.</p>`.
  5. **Optional Video Tutorial section (rendered only when `meal.youtubeUrl !== null`):**
     - `<section aria-labelledby="video-heading" className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">` with `<h2 id="video-heading" className="text-xl font-semibold text-gray-900 mb-3">Video Tutorial</h2>` and an external link:
       ```tsx
       <a
         href={meal.youtubeUrl}
         target="_blank"
         rel="noopener noreferrer"
         className="inline-flex items-center gap-2 min-h-11 px-5 py-2.5 rounded-lg bg-red-700 hover:bg-red-800 text-white font-medium border border-transparent transition-colors"
       >
         Watch on YouTube
         <span className="sr-only">(opens in a new tab)</span>
         <span aria-hidden="true">↗</span>
       </a>
       ```
       (`bg-red-700` on white gives > 6.4:1 contrast; accessible name starts with visible label `"Watch on YouTube"` for WCAG 2.5.3 *Label in Name*; `meal.youtubeUrl` is already allowlisted by `safeYoutubeUrl`).

### 3. Create `pages/meals/[id].tsx` (`getServerSideProps`, Status & Cache Headers, State Switching)
- Export the discriminated-union `MealDetailPageProps` (using `type` per `typescript-conventions.md` because `interface` cannot express discriminated unions; strictly JSON-serialisable with `null` instead of `undefined`):
  ```ts
  export type MealDetailPageProps =
    | {
        status: "found";
        meal: MealDetailDto;
        returnPath: string;
      }
    | {
        status: "not_found";
        reason: "invalid_id" | "not_found";
        returnPath: string;
      }
    | {
        status: "error";
        errorMessage: string;
        retryHref: string;
        returnPath: string;
      };
  ```
- Implement `export const getServerSideProps: GetServerSideProps<MealDetailPageProps>`:
  1. Extract `rawId = context.params?.id` (normalising `string[]` to `undefined` so `parseMealId` rejects non-scalar params) and sanitise `returnPath = getSafeReturnPath(context.query.from)`.
  2. Call `const validId = parseMealId(rawId);`:
     - If `validId === null`: set `context.res.statusCode = 404`, set `Cache-Control: no-store`, and return `{ props: { status: "not_found", reason: "invalid_id", returnPath } }` immediately without calling `getMealById` or issuing any HTTP request.
  3. Call `const result = await getMealById(validId);`:
     - **Healthy hit (`result.ok`):**
       - Set `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` and `Netlify-CDN-Cache-Control: public, durable, s-maxage=60, stale-while-revalidate=300`.
       - Return `{ props: { status: "found", meal: result.data, returnPath } }`.
     - **Invalid ID or Not Found (`result.error.code === "INVALID_ID" || result.error.code === "NOT_FOUND"`):**
       - Covers both non-existent numeric IDs (`{ meals: null }`) and upstream `{ meals: "Invalid ID" }` responses without throwing a `500`.
       - Set `context.res.statusCode = 404` and `Cache-Control: no-store`.
       - Return `{ props: { status: "not_found", reason: result.error.code === "INVALID_ID" ? "invalid_id" : "not_found", returnPath } }`.
     - **Upstream / Network / Timeout / Invalid Response error:**
       - Set `context.res.statusCode = 503` and `Cache-Control: no-store`.
       - Build canonical `retryHref`: `returnPath !== "/" ? `/meals/${encodeURIComponent(validId)}?from=${encodeURIComponent(returnPath)}` : `/meals/${encodeURIComponent(validId)}``.
       - Return `{ props: { status: "error", errorMessage: "We could not load this recipe right now. Please try again shortly.", retryHref, returnPath } }`.
- Implement default export `MealDetailPage(props: MealDetailPageProps)`:
  - Render dynamic `<Head>` metadata per state:
    - `found`: `<title>{`${props.meal.name} | Recipe Finder`}</title>` plus concise `<meta name="description" ... />`.
    - `not_found`: `<title>Meal Not Found | Recipe Finder</title>` and `<meta name="robots" content="noindex" />`.
    - `error`: `<title>Unable to Load Recipe | Recipe Finder</title>`.
  - Switch cleanly on `props.status`:
    - `"found"` -> `<MealDetail meal={props.meal} returnPath={props.returnPath} />`.
    - `"not_found"` -> `<ErrorView statusCode={404} title="Meal Not Found" message={props.reason === "invalid_id" ? "The meal ID provided is not valid. Please check the link or return to browse recipes." : "The meal you're looking for doesn't exist or has been removed."} backHref={props.returnPath} backLabel={props.returnPath === "/" ? "Back to Home" : "Back to search results"} />`.
    - `"error"` -> `<div className="max-w-2xl mx-auto my-8"><ErrorBanner headingLevel="h1" title="Unable to load recipe" message={props.errorMessage} retryHref={props.retryHref} resetHref={props.returnPath} resetLabel={props.returnPath === "/" ? "Back to Home" : "Back to search results"} /></div>`.

### 4. Add Component, SSR & Page Tests (per ADR-003)
- **`components/ui/ErrorView.test.tsx` & `components/ui/ErrorBanner.test.tsx`:** Add focused tests for the new optional `backHref`/`backLabel` (`ErrorView`) and `headingLevel="h1"` / `resetLabel` (`ErrorBanner`) props whilst verifying default behaviour remains unchanged.
- **`components/MealDetail.test.tsx` (`jsdom`):**
  - Renders `<h1>` meal name, hero `<Image>` (`alt={meal.name}`, `preload` prop handling), category and area badges with `border-transparent`, tags list (`<ul aria-label="Recipe tags">`), dynamic ingredients list with measurements and empty-measure graceful rendering, multi-step instructions inside `<ol>`, single-step instruction inside `<p>` (no `<ol>`), empty ingredients/instructions fallback copy, validated YouTube link (`target="_blank"`, `rel="noopener noreferrer"`), and back `<Link>` pointing to `returnPath`.
  - Verifies absent optional metadata (`category: null`, `area: null`, `tags: []`, `youtubeUrl: null`) omits empty badges/sections and `thumbnail: null` renders the `"No image available"` fallback without `<Image>`.
- **`tests/pages/meals/[id].ssr.test.ts` (`/** @jest-environment node */`):**
  - Mocks `@/lib/services/mealdb` (`getMealById`) and creates typed `GetServerSidePropsContext` with tracked `res.statusCode` and `res.setHeader` assertions.
  - Covers:
    1. Valid meal ID returning `status: "found"`, healthy status code, and `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` + `Netlify-CDN-Cache-Control: public, durable, s-maxage=60, stale-while-revalidate=300`.
    2. Safe `from` query preservation (`/?search=chicken&category=Chicken&page=2`) and open-redirect rejection (`https://evil.example`, `//evil.example`, `/\evil.example`, `/meals/123` -> `"/"`).
    3. Malformed non-numeric or missing ID (`"5309988xxx"`, `""`, `undefined`, array param) short-circuiting before `getMealById`, returning `status: "not_found"`, `reason: "invalid_id"`, `res.statusCode = 404`, and `Cache-Control: no-store`.
    4. Non-existent numeric ID (`getMealById` returning `NOT_FOUND`) -> `status: "not_found"`, `reason: "not_found"`, `res.statusCode = 404`, `Cache-Control: no-store`.
    5. Upstream `{ meals: "Invalid ID" }` (`getMealById` returning `INVALID_ID`) -> `status: "not_found"`, `reason: "invalid_id"`, `res.statusCode = 404`, `Cache-Control: no-store`.
    6. Upstream/network/timeout failure (`TIMEOUT`, `NETWORK_ERROR`, `UPSTREAM_ERROR`, `INVALID_RESPONSE`) -> `status: "error"`, `res.statusCode = 503`, `Cache-Control: no-store`, friendly copy, and canonical `retryHref` preserving valid `from`.
    7. Strict `JSON.stringify` serialisation safety (zero `undefined` fields across all three states).
- **`tests/pages/meals/[id].test.tsx` (`jsdom`):**
  - Renders `<MealDetailPage {...props} />` across `found`, `not_found` (`not_found` and `invalid_id`), and `error` states, asserting single `<h1>`, landmarks, `role="alert"`, progressive retry/back links, and absence of raw stack traces.

### 5. Visual & No-JS Verification Checkpoint
- Run `npm run dev` and inspect `/meals/<valid-id>` (e.g. from a filtered/paginated homepage card), a meal with sparse optional fields, `/meals/5309988` (non-existent numeric ID), and `/meals/5309988xxx` (malformed ID) across desktop (`lg+`) and `320px` mobile viewports with both JS enabled and JS disabled. Confirm back navigation returns to the preserved search/filter URL (or `/` on direct/new-tab visits) and zero horizontal overflow occurs.

---

## Pitfalls & Guardrails

1. **Preserve a single `<h1>` across every state:** `found` renders `<h1>{meal.name}</h1>`, `not_found` renders `ErrorView`'s `<h1>Meal Not Found</h1>`, and `error` renders `ErrorBanner` with `headingLevel="h1"`—avoiding the missing-`<h1>` trap if `ErrorBanner`'s default `<h2>` were used directly on `/meals/[id]`.
2. **Never return `500` on malformed IDs or `{ meals: "Invalid ID" }`:** Validate `params.id` with `parseMealId` before fetching and map both `INVALID_ID` and `NOT_FOUND` to HTTP `404` + `Cache-Control: no-store` + friendly `ErrorView`.
3. **Pages Router client-side navigation on `404`/`503`:** Setting `res.statusCode = 404` or `503` in `getServerSideProps` causes Next.js Pages Router's `/_next/data/...` fetch to fall back cleanly to a full SSR navigation if a user clicks a `<Link>` to a missing or errored meal, preserving proper HTTP semantics on both direct visits and client transitions.
4. **Never use `history.back()` for back navigation:** Always use `<Link href={returnPath}>` sanitised by `getSafeReturnPath(context.query.from)` so back navigation works with JS disabled, preserves search/filter/page state when coming from `MealCard`, and never exits the application on direct/new-tab visits.
5. **Next.js 16 `preload` and `next/image` mocks in Jest:** Use `preload` (not deprecated `priority`) on the detail hero `<Image>`. In `MealDetail.test.tsx`, handle `next/image` cleanly if mocked or rendered under `jsdom` so React does not warn on boolean `fill`/`preload` attributes forwarded to a raw `<img>`.
6. **Avoid double-numbering or single-item `<ol>`:** Render `<ol>` only when `meal.instructions.length > 1` and `<p>` when `meal.instructions.length === 1`; rely on Block 1's `parseInstructions` to strip upstream `"STEP N"` / `"1. "` prefixes.
7. **Bracket filenames in Jest & ADR-003 compliance:** Place route tests under `tests/pages/meals/[id].ssr.test.ts` (`/** @jest-environment node */`) and `tests/pages/meals/[id].test.tsx`—never inside `pages/meals/`. Quote bracketed paths when running targeted Jest commands in `zsh` (e.g. `npx jest "tests/pages/meals/[id].test.tsx"`).
8. **Strict JSON serialisation, `interface` rule & UK English:** Emit `null` (never `undefined`) for absent DTO/SSR props, follow `typescript-conventions.md` (`interface` for object props, `type` strictly for the discriminated union `MealDetailPageProps`), and use British (UK) English throughout prose, comments, JSDoc, and tests.

---

## Verification Checklist (Standing Gate)

Run all checks explicitly (Next.js 16 `next build` no longer runs ESLint):
- [ ] `npm run lint` — 0 warnings/errors.
- [ ] `npm run typecheck` (`tsc --noEmit`) — 0 errors.
- [ ] `npm test` — all existing and new Block 7 suites (`ErrorView.test.tsx`, `ErrorBanner.test.tsx`, `MealDetail.test.tsx`, `tests/pages/meals/[id].ssr.test.ts`, `tests/pages/meals/[id].test.tsx`) pass deterministically.
- [ ] `npm run build` (or `npx next build --webpack` in sandboxed environments) — production build succeeds cleanly.
- [ ] Manual desktop (`lg+`) and `320px` mobile inspection completed with both JS enabled and JS disabled (valid meal, non-existent ID `404`, malformed ID `404`, and preserved back-link state).
- [ ] `git status` — confirms only Block 7 files are added/modified with zero new dependencies.
