# Block 8: E2E, No-JS & Automated Accessibility Verification

**Source Plan:** `docs/Assessment-Plan.md` (Block 8)  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-001](../DECISIONS.md#adr-001-standardise-on-a-light-only-palette), [ADR-002](../DECISIONS.md#adr-002-unified-get-form-via-html5-form-attribute), [ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes), [ADR-004](../DECISIONS.md#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication), [ADR-005](../DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis))  
**Requirements Covered:** `REQUIREMENTS.md` 1.2, 2.2, 4.4, 7.1, 7.2, 8.1, General Must Haves (progressive enhancement without JavaScript, `getServerSideProps` SSR, strict TypeScript), Bonus Points (WCAG 2.2 AA accessibility, ARIA/landmarks, keyboard & reflow ergonomics, graceful JS enhancements)  
**Suggested Commit:** `test(e2e): add Playwright user flows, no-JS checks, and axe-core audits`

---

## Goal

Prove real-browser end-to-end behaviour, progressive enhancement with JavaScript disabled (explicitly validating ADR-002's `form="recipe-search-form"` cross-element `GET` submission from both `"Search"` and `<noscript>` `"Apply Filters"`), `320px` mobile reflow alongside native `<details>`/`<summary>` ergonomics, and automated WCAG 2.2 AA compliance via `@axe-core/playwright` across both JS-enabled and JS-disabled modes, backed by a deterministic, zero-dependency local `node:http` TheMealDB stub server wired through `MEALDB_API_BASE_URL`.

---

## Already Completed in Previous Blocks

- **`lib/services/mealdb.ts` (Blocks 3, 3b, 3c):** Reads `MEALDB_API_BASE_URL` (defaulting to `https://www.themealdb.com/api/json/v1/1`, validated by `baseUrlSchema` allowing both `http:` and `https:`), caches metadata (`list.php?c=list`, `list.php?a=list` with `strArea → strCountry[]` resolution) and queries without caching upstream errors (`MealDbRequestError`), validates 54-key meal objects and 5-key filter summaries, and handles `{ meals: null }` and `{ meals: "Invalid ID" }` cleanly.
- **`pages/api/health.ts` (Block 0):** Accepts `GET` only and returns HTTP `200` (`Cache-Control: no-store`), ready to serve as Playwright's Next.js `webServer` readiness probe.
- **`components/SearchBar.tsx`, `components/FilterPanel.tsx` & `components/ActiveFilters.tsx` (Block 5):** Implements the unified `<form id="recipe-search-form" method="GET" action="/">` topology (ADR-002) with `form="recipe-search-form"` on every `<input type="checkbox">` and the `<noscript>`-wrapped `"Apply Filters"` `<button type="submit">`, outer `<details open={isOpen}>` driven by `useIsLg()` (`useState(true)` SSR default, collapsing on mobile JS mount `< 1024px`) with `<summary className="lg:hidden">`, and `"Clear all"` rendered as a progressive `<Link>`.
- **`pages/index.tsx`, `components/Pagination.tsx`, `components/EmptyState.tsx` & `components/ui/ErrorBanner.tsx` (Block 6):** Provides SSR search/filter/pagination (`DEFAULT_PAGE_SIZE = 12`), `"Found N meals (Page X of Y)"` results heading, permanently mounted `role="status"` live region, `flex-wrap` pagination with `"Page X of Y"`, unmatched filter `EmptyState`, and retryable `role="alert"` `ErrorBanner`.
- **`pages/meals/[id].tsx`, `components/MealDetail.tsx` & `components/ui/ErrorView.tsx` (Block 7):** Delivers the SSR detail route returning HTTP `200` (valid meal), `404` (`invalid_id` / `not_found`), or `503` (upstream error with `headingLevel="h1"` on `ErrorBanner`), progressive `"Back to search"` / `"Back to search results"` `<Link>` sanitised via `getSafeReturnPath`, and `next/image` `preload` hero alongside the `"No image available"` fallback.
- **`docs/themealdb-api-contract.md` (Block 3b):** Documents empirically verified live upstream envelopes and edge cases to mirror faithfully in `e2e/mock-mealdb-server.mjs`.

---

## Scope & Non-Goals

- **In scope:**
  - Installing exact-pinned devDependencies (`@playwright/test`, `@axe-core/playwright`, respecting `.npmrc` `save-exact=true` after verifying peer compatibility with Node 22+, TypeScript `6.0.3`, and ESLint `10.16.0`) and Chromium binaries (`npx playwright install chromium`).
  - Updating repository configuration for ADR-003 and clean build/lint/test separation:
    - `jest.config.js`: add `testPathIgnorePatterns: ["<rootDir>/node_modules/", "<rootDir>/.next/", "<rootDir>/e2e/"]` so Jest never attempts to execute Playwright specs.
    - `eslint.config.mjs`: add Playwright output directories (`playwright-report/**`, `test-results/**`) to `globalIgnores`.
    - `.gitignore`: ignore `/playwright-report/`, `/test-results/`, and `/blob-report/`.
    - `package.json`: add `"test:e2e": "npm run build && playwright test"` and `"test:e2e:run": "playwright test"` (allowing re-runs against an existing production build without rebuilding).
  - Creating `e2e/mock-mealdb-server.mjs` (zero extra dependencies, pure Node 22 LTS `node:http` ESM).
  - Creating `playwright.config.ts` targeting Chromium against `next start` (production build, zero dev-overlay DOM noise) on a dedicated port (`127.0.0.1:3001`) wired to the stub server (`http://127.0.0.1:4010/api/json/v1/1`) via `MEALDB_API_BASE_URL`.
  - Creating `e2e/recipe-finder.spec.ts` covering JS-enabled user journeys, `javaScriptEnabled: false` progressive enhancement (including cross-element ADR-002 form submission from both `"Search"` and `<noscript>` `"Apply Filters"`), `320px` mobile reflow + native `<summary>` toggle, and `@axe-core/playwright` WCAG 2.2 AA audits in both JS-enabled and JS-disabled modes.
  - Fixing any genuine WCAG 2.2 AA violation surfaced by `@axe-core/playwright` directly in application code (never suppressing axe rules).
- **Out of scope:**
  - Comprehensive `README.md` documentation pass and manual keyboard/zoom/screen-reader audit (Block 7b).
  - Netlify deployment configuration (`netlify.toml`), CDN security headers, and GitHub Actions CI workflow (Block 9).
  - Cross-browser Firefox/WebKit matrix (keep Chromium-only to match time-boxed Stretch Priority 1).
  - Adding test-only branching or routes inside `pages/` or `lib/` (the application talks to the stub exclusively via `MEALDB_API_BASE_URL`).

---

## Ordered Implementation Steps

### 1. Install Playwright & Axe Dependencies and Configure Tooling Hygiene

- Check peer-dependency compatibility with Node 22+, TypeScript `6.0.3`, and ESLint `10.16.0`, then install `@playwright/test` and `@axe-core/playwright` as devDependencies (`npm install -D @playwright/test @axe-core/playwright`, letting `.npmrc` `save-exact=true` pin exact versions).
- Install Chromium for Playwright:
  ```bash
  npx playwright install chromium
  ```
- Update `jest.config.js` (per ADR-003) to exclude `e2e/` from Jest discovery:
  ```js
  testPathIgnorePatterns: [
    "<rootDir>/node_modules/",
    "<rootDir>/.next/",
    "<rootDir>/e2e/",
  ],
  ```
- Update `eslint.config.mjs` `globalIgnores` to include `"playwright-report/**"` and `"test-results/**"`.
- Update `.gitignore` to ignore `/playwright-report/`, `/test-results/`, and `/blob-report/`.
- Update `package.json` `scripts` to add:
  ```json
  "test:e2e": "npm run build && playwright test",
  "test:e2e:run": "playwright test"
  ```

### 2. Create the Deterministic Local Stub Server (`e2e/mock-mealdb-server.mjs`)

- Implement a zero-dependency Node 22 LTS ESM HTTP server using `node:http`, listening on `127.0.0.1` and `Number(process.env.MOCK_MEALDB_PORT ?? 4010)`.
- Serve the verified contract shapes from `docs/themealdb-api-contract.md` under `/api/json/v1/1/`:
  - **`list.php?c=list`:** Return `{ meals: [...] }` with realistic categories (`Beef`, `Chicken`, `Dessert`, `Seafood`, `Vegetarian`).
  - **`list.php?a=list`:** Return `{ meals: [...] }` with `{ strArea, strCountry }` pairs covering:
    - Legacy demonyms (`Italian` → `Italy`, `British` → `United Kingdom`, `Japanese` → `Japan`).
    - Migrated demonyms where live `filter.php?a=<demonym>` returns `{"meals": null}` and `filter.php?a=<strCountry>` returns meals (`Belgian` → `Belgium`, `French` → `France`, `Indian` → `India`).
    - Multi-country shared demonym (`Channel Islander` → `Guernsey` and `Jersey`).
    - Comma-containing area name (`Antiguan, Barbudan` → `Antigua and Barbuda`).
  - **Fixture dataset:**
    - Include at least **15 `Chicken` meals** (spanning 2 pages at `DEFAULT_PAGE_SIZE = 12`: 12 items on page 1 and 3 items on page 2) alongside `Beef`, `Dessert`, and `Vegetarian` meals so OR-within-type, AND-across-type, and search + filter intersections are all exercised deterministically.
    - Populate full 54-key meal objects with the 6 undocumented upstream keys (`strMealAlternate`, `strCountry`, `strSource`, `strImageSource`, `strCreativeCommonsConfirmed`, `dateModified`) and realistic `https://www.themealdb.com/images/media/meals/...jpg` thumbnail URLs.
    - Include contract edge cases verified in Block 3b/3c:
      - Migrated meal (`53466`, *Belgian Waterzooi Chicken*) with `strArea: null`, `strCountry: "Belgium"`, `strTags: null`, `strYoutube: ""`, trailing-space measures (`"100g "`), and mixed `""`/`null`/`" "` empty ingredient/measure slots.
      - Rich meal (`52772`, *Teriyaki Chicken Casserole*) with multi-step instructions containing `"STEP 1\r\n1. ..."` prefixes (proving `<ol>` renders without double numbering), comma-separated `strTags` (`"Meat,Casserole"`), and a valid `https://www.youtube.com/watch?v=...` tutorial link.
      - Meal with leading whitespace on `strMeal` (`" Bubble & Squeak"`, `52885`) verifying `sortMealsByName` trims before sorting, a meal with single-paragraph instructions (proving `<p>` renders instead of a single-item `<ol>`), and a meal with `strMealThumb: null` (proving the `"No image available"` fallback).
  - **List, search & lookup endpoints:**
    - `filter.php?c=...`: Return 5-key summaries (`{ idMeal, strMeal, strMealThumb, strArea, strCountry }`), case-insensitively, or `{"meals": null}` when unrecognised/empty.
    - `filter.php?a=...`: Return 5-key summaries matching `strCountry` and legacy demonyms whilst returning `{"meals": null}` for migrated demonyms (`Belgian`, `French`, `Indian`) so Block 3c's `strArea → strCountry` resolution is proven end-to-end.
    - `search.php?s=...`: Return up to 25 full 54-key meals matching `strMeal` case-insensitively, or `{"meals": null}` when empty.
    - `lookup.php?i=...`: Return 1 full 54-key meal for matching IDs, `{"meals": null}` for non-existent numeric IDs (such as `5309988`), and `{"meals": "Invalid ID"}` for empty or non-numeric IDs.
  - **Stateless deterministic upstream-error sentinels (safe under parallel workers & `ServerCache`):**
    - `search.php?s=trigger-upstream-error` → HTTP `500` `{"error": "Simulated upstream failure"}`.
    - `lookup.php?i=9999999` → HTTP `500` `{"error": "Simulated upstream failure"}`.
    - Because `ServerCache` never caches upstream errors and these triggers are stateless, parallel Playwright workers never race or pollute each other's cache entries.

### 3. Configure `playwright.config.ts`

- Create `playwright.config.ts` with:
  - `testDir: "./e2e"`, `fullyParallel: true`, `forbidOnly: Boolean(process.env.CI)`, `retries: process.env.CI ? 2 : 0`, `reporter: [["list"], ["html", { open: "never" }]]`.
  - `use`: `baseURL: "http://127.0.0.1:3001"`, `trace: "on-first-retry"`, `screenshot: "only-on-failure"`.
  - Single `chromium` project (`...devices["Desktop Chrome"]`, viewport `1280×800`).
  - Dual `webServer` entries:
    1. `command: "node e2e/mock-mealdb-server.mjs"`, `url: "http://127.0.0.1:4010/api/json/v1/1/list.php?c=list"`, `env: { MOCK_MEALDB_PORT: "4010" }`, `reuseExistingServer: !process.env.CI`.
    2. `command: "npx next start -H 127.0.0.1 -p 3001"`, `url: "http://127.0.0.1:3001/api/health"`, `env: { MEALDB_API_BASE_URL: "http://127.0.0.1:4010/api/json/v1/1", NODE_ENV: "production" }`, `reuseExistingServer: !process.env.CI`.
- Targeting `next start` (production build) rather than `next dev` prevents Next.js dev-overlay DOM elements from interfering with `@axe-core/playwright` and eliminates on-demand dev compilation latency.

### 4. Implement E2E, No-JS, Reflow & Axe-Core Spec (`e2e/recipe-finder.spec.ts`)

- Create two concise internal helpers at the top of `e2e/recipe-finder.spec.ts`:
  - `stubNextImages(page)`: intercepts `**/_next/image*` via `page.route()` (network-layer interception, active in both JS-enabled and JS-disabled contexts) and fulfills with a valid inline 1×1 PNG buffer (`status: 200`, `contentType: "image/png"`), keeping E2E runs 100% offline with zero external requests to `www.themealdb.com`, zero test-fixture pollution inside `public/`, and real loaded `<img>` elements.
  - `expectAccessiblePage(page)`: runs `new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()` and asserts `results.violations` contains zero violations (ensuring 0 critical/serious violations and 0 total violations).
- Organise tests into four `test.describe` blocks:
  1. **Core user journeys (JS enabled, desktop `1280×800`):**
     - **Default landing state:** Visits `/`, verifies `EmptyState` copy (`"Search for a meal or use filters to discover recipes!"`), confirms the desktop filter sidebar `<details>` is open, and confirms the `<noscript>` `"Apply Filters"` button is not exposed as an interactive button when JS is enabled.
     - **Search + multi-select OR/AND filtering:** Searches and toggles multiple `Category` checkboxes (OR) plus migrated demonym `Belgian` and comma-containing `Antiguan, Barbudan` (OR within `Area`, AND across `Category` × `Area`), verifying URL query parameters, `ActiveFilters` badges, `role="status"` live announcement, single-badge removal preserving `search`, and `"Clear all"` preserving `search`.
     - **Filter-only pagination:** Navigates to `/?category=Chicken` (15 stub meals), verifies `"Found 15 meals (Page 1 of 2)"`, 12 rendered meal cards, `"Page 1 of 2"`, disabled Previous link, clicking `"Next page"` to reach page 2 with 3 cards and disabled Next link, and out-of-range `?page=99` clamping cleanly to page 2.
     - **Recipe detail navigation & preserved back link:** Clicks a card from filtered/paginated results to `/meals/53466?from=...`, verifies the `Belgium` fallback badge, trimmed ingredients/measures, and `"Back to search results"` returning to the exact filtered/paginated URL. Directly visits `/meals/52772` to verify `<ol>` multi-step instructions without double numbering, tags, validated YouTube link (`rel="noopener noreferrer"`), and `"Back to search"` pointing to `/`. Visits the sparse/no-thumbnail meal to verify the `"No image available"` fallback and single-paragraph `<p>` instruction.
     - **Empty, `404` & upstream-error states:** Verifies `/?category=yyy&area=xxx` renders the unmatched empty banner and `"Clear all"`, `/meals/5309988` returns HTTP `404` (`"Meal Not Found"`), `/meals/5309988xxx` returns HTTP `404` (never `500`), `/?search=trigger-upstream-error` renders the `role="alert"` `ErrorBanner`, and `/meals/9999999` returns HTTP `503` with `<h1>Unable to load recipe</h1>`.
  2. **Progressive enhancement (`test.use({ javaScriptEnabled: false })`, desktop `1280×800`):**
     - Verifies the desktop SSR sidebar `<details>` renders with the `open` attribute immediately without clicking `<summary>`, and `<noscript>` `"Apply Filters"` is visible and clickable.
     - **Cross-element ADR-002 `GET` submission via `"Search"`:** Types a search query, ticks external `Category` and `Cuisine / Area` checkboxes, and clicks `"Search"`, asserting the navigated URL contains `search`, `category`, and `area` and renders matching filtered results.
     - **Cross-element ADR-002 `GET` submission via `<noscript>` `"Apply Filters"`:** Types a search query, ticks external checkboxes, and clicks `"Apply Filters"`, asserting the navigated URL contains `search`, `category`, and `area` and renders matching filtered results.
     - Verifies native `<a>` badge removal, `"Clear all"`, pagination (`Page 1` → `Page 2`), and detail navigation + `"Back to search results"` work end-to-end without JS.
  3. **Mobile viewport (`320×640`) & WCAG 1.4.10 Reflow (both JS-disabled and JS-enabled):**
     - **`javaScriptEnabled: false` at `320×640`:** Verifies `<summary>` (`"Filters"`) is visible, natively collapses and re-expands `<details>` on click, and asserts zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`) across the homepage, filtered pagination, and detail page.
     - **`javaScriptEnabled: true` at `320×640`:** Verifies `useIsLg()` collapses `<details>` on mount, clicking `"Filters"` expands it, checking a filter updates `"Filters (1 active)"`, and zero horizontal overflow occurs across the homepage, filtered pagination, and detail page.
  4. **Automated WCAG 2.2 AA accessibility audits (`@axe-core/playwright`) in both JS-enabled and JS-disabled modes:**
     - Runs `expectAccessiblePage(page)` across default homepage (`/`), filtered + paginated results (`/?category=Chicken`), unmatched empty results (`/?category=yyy&area=xxx`), valid recipe detail (`/meals/52772`), `404` detail (`/meals/5309988`), and upstream error states (`/?search=trigger-upstream-error`, `/meals/9999999`) under **both** `javaScriptEnabled: true` and `javaScriptEnabled: false`, asserting 0 violations.

---

## Pitfalls & Guardrails

1. **Offline `/_next/image` optimisation:** Never weaken `next.config.ts` `images.remotePatterns` or place test-only images inside `public/`. Intercept `**/_next/image*` via Playwright's `page.route()` (which operates at Chromium's network layer and works identically when `javaScriptEnabled: false`) and return a tiny inline PNG so fixtures can use realistic `https://www.themealdb.com/images/...` URLs with zero external network calls.
2. **Production server (`next start`) over `next dev`:** Always run Playwright against `next start` (not `next dev`) so Next.js dev-overlay DOM nodes never trip `@axe-core/playwright` and on-demand dev compilation never introduces route timing flakes.
3. **Dedicated E2E ports (`3001` / `4010`):** Bind Next.js to `127.0.0.1:3001` and the stub server to `127.0.0.1:4010` so E2E runs never collide with a developer's local `npm run dev` session on port `3000`.
4. **Stateless upstream-error sentinels vs. `ServerCache`:** Never use mutable global toggle endpoints on `e2e/mock-mealdb-server.mjs` that could race across parallel workers or leave stale cached entries in `ServerCache`. Use deterministic sentinel inputs (`search=trigger-upstream-error`, `id=9999999`) because `ServerCache` never caches upstream errors.
5. **`@axe-core/playwright` under `javaScriptEnabled: false`:** Playwright injects `axe-core` via CDP `Runtime.evaluate`, which continues to execute when `javaScriptEnabled: false` disables page scripts and renders `<noscript>` controls. Fix any genuine accessibility defect uncovered in the no-JS DOM (such as the rendered `"Apply Filters"` button or `<details>`/`<summary>` focus/contrast) in application code rather than suppressing axe rules.
6. **TypeScript 6 & ESLint 10 compliance in `e2e/` and `playwright.config.ts`:** Both files are covered by `tsconfig.json` (`**/*.ts`) and `eslint.config.mjs` (including `@typescript-eslint/consistent-type-definitions: ["error", "interface"]`); use `interface` for object shapes, strict typing with zero `any`, Node 22 LTS APIs only in `e2e/mock-mealdb-server.mjs`, and British (UK) English throughout comments and test descriptions.
7. **Jest isolation (ADR-003) & sandboxed execution notes:** Ensure `jest.config.js` ignores `<rootDir>/e2e/` so `npm test` remains fast and isolated from Playwright specs; note that launching Chromium and binding local ports may require unsandboxed execution in restricted environments.

---

## Verification Checklist (Standing Gate)

Run all checks explicitly (Next.js 16 `next build` no longer runs ESLint):
- [ ] `npm run lint` — 0 warnings/errors across application code, `playwright.config.ts`, `e2e/mock-mealdb-server.mjs`, and `e2e/recipe-finder.spec.ts`.
- [ ] `npm run typecheck` (`tsc --noEmit`) — 0 errors.
- [ ] `npm test` — all existing Jest unit/component/SSR suites pass without picking up `e2e/` specs.
- [ ] `npm run build` — production build succeeds cleanly.
- [ ] `npm run test:e2e` — all Playwright JS-enabled, `javaScriptEnabled: false`, `320px` mobile reflow, and `@axe-core/playwright` (WCAG 2.2 AA) tests pass deterministically offline against `e2e/mock-mealdb-server.mjs`.
- [ ] `git status` — confirms only Block 8 files are added/modified, exact-pinned versions in `package.json`, and no untracked `playwright-report/` or `test-results/` artefacts.
