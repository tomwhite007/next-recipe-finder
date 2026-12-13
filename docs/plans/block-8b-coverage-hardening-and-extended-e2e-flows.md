# Block 8b: Coverage Hardening, jsdom `<search>` Polyfill & Extended E2E Flows

**Source Plan:** Follow-up hardening pass to Block 8 (`docs/plans/block-8-e2e-no-js-and-accessibility-verification.md`)  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-002](../DECISIONS.md#adr-002-unified-get-form-via-html5-form-attribute), [ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes), [ADR-004](../DECISIONS.md#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication), [ADR-005](../DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis))  
**Requirements Covered:** `REQUIREMENTS.md` 1.1–1.5, 2.1–2.6, 3.3, 4.3–4.7, 5.7, 6.1–6.3, 7.1–7.2, 8.1, General Must Haves, Bonus Points  
**Suggested Commit:** `test(coverage): enforce Jest thresholds, polyfill search tag, and expand E2E flows`

---

## Goal

1. **Maximise unit and SSR coverage & enforce thresholds:** Raise Jest coverage from `96.28%` statements / `92.27%` branches / `99.43%` functions to `99.79%` statements / `99.70%` branches / `100%` functions (`30` suites, `218` tests), remove structurally unreachable branches, and enforce regression gates via `coverageThreshold` (`statements: 98`, `branches: 95`, `functions: 100`, `lines: 98`).
2. **Eliminate the jsdom `<search>` warning cleanly:** Add a feature-detected WHATWG HTML Living Standard `<search>` prototype polyfill in `jest.setup.js` so React 19 renders `<search>` in jsdom (`< 27`) as an `HTMLElement` rather than `HTMLUnknownElement`, without mocking or suppressing `console.error`.
3. **Close E2E user-flow gaps:** Expand the Playwright suite from `25` to `31` tests to verify custom `404` routing, `/api/health`, `?from=` open-redirect rejection, transient error recovery via `"Try again"` (both JS-enabled and JS-disabled), `"Previous page"` / numbered page links, skip-link and keyboard navigation, scroll and draft search preservation, SSR `Cache-Control` headers, and delayed route-loading feedback.

---

## Scope & Non-Goals

- **In scope:**
  - `jest.setup.js`, `jest.config.js`, and `eslint.config.mjs` (ignoring `coverage/**`).
  - Minimal dead-branch clean-ups in `lib/services/mealdb.ts`, `lib/domain/meal.ts`, `components/Pagination.tsx`, and `lib/cache/serverCache.ts`.
  - Targeted unit/SSR tests across `lib/services/mealdb.test.ts`, `tests/pages/_document.test.tsx`, `tests/pages/index.ssr.test.ts`, `tests/pages/index.test.tsx`, `tests/pages/meals/[id].test.tsx`, `components/MealCard.test.tsx`, `components/MealDetail.test.tsx`, `components/Pagination.test.tsx`, `components/ui/ErrorBanner.test.tsx`, `hooks/useFilterForm.test.ts`, `hooks/useRouteLoading.test.ts`, `lib/domain/meal.test.ts`, `lib/domain/filters.test.ts`, and `lib/schemas/query.test.ts`.
  - E2E mock triggers and scenario expansions in `e2e/mock-mealdb/server.mjs`, `e2e/helpers.ts`, `e2e/recipe-finder.spec.ts`, and `e2e/recipe-finder.no-js.spec.ts`.
- **Out of scope:**
  - Playwright V8 code-coverage instrumentation or E2E coverage thresholds (unit/SSR thresholds carry the code-coverage gate).
  - Mutating `list.php` metadata responses in the shared E2E stub server (would race with 24h `ServerCache` across parallel workers; partial metadata degradation remains covered by Jest SSR tests).
  - Modifying `next.config.ts` or introducing Block 9 deployment/CI configuration.

---

## Ordered Implementation Steps

1. **Feature-detect and polyfill `<search>` in `jest.setup.js`:**
   - Guard against `@jest-environment node` suites (`typeof document !== "undefined"` etc.) and check `document.createElement("search") instanceof HTMLUnknownElement`.
   - Wrap `Document.prototype.createElement` to upgrade `"search"` elements from `HTMLUnknownElement` to `HTMLElement.prototype` so legitimate unknown-tag errors still warn.
2. **Tidy structurally unreachable branches:**
   - **`lib/services/mealdb.ts`:** Unify dynamic ingredient/measure slot mapping using `const fieldMatch = ingredientMatch ?? measureMatch;` and accumulate `categoryLists` / `areaLists` directly inside the error-checking loops.
   - **`lib/domain/meal.ts`:** Remove the unreachable post-prefix empty check in `parseInstructions`.
   - **`components/Pagination.tsx`:** Make `isActive: boolean` required on the private `PaginationLink` component.
   - **`lib/cache/serverCache.ts`:** Simplify `invalidateByPrefix` after `purgeStale()` to delete snapshotted keys directly and count `matchingKeys.length`.
3. **Add targeted unit and SSR tests:**
   - **`lib/services/mealdb.test.ts`:** Cover `DEFAULT_FETCH_TIMEOUT_MS` and default service options, null/invalid payloads for category/area/filter/search endpoints, `response.json()` timeouts, error propagation across `getAreas` / `searchAndFilterMeals`, unexpected non-`MealDbRequestError` catch fallbacks, and empty/blank/duplicate allowlists.
   - **`tests/pages/_document.test.tsx`:** Test `Document` via `renderToStaticMarkup` in `@jest-environment node` with `next/document` mocked via `createElement` (`lang="en"`, body classes, zero ESLint `@next/next/no-head-element` warnings).
   - **`tests/pages/*.test.*`, `components/**/*.test.tsx`, `hooks/*.test.ts`, `lib/**/*.test.ts`:** Close remaining single-badge, ellipsis, `retryHref` default, `toggleArea` removal, missing `router.events`, `strInstructions: null`, percent-decoding/encoded-backslash thumbnail, whitespace filter, non-string array param, and partial/combined metadata failure branches.
4. **Configure Jest `coverageThreshold` and ESLint ignores:**
   - Add global `coverageThreshold` (`statements: 98`, `branches: 95`, `functions: 100`, `lines: 98`) to `jest.config.js`.
   - Add `"coverage/**"` to `globalIgnores` in `eslint.config.mjs`.
5. **Expand Playwright E2E scenarios (`25` → `31` tests):**
   - **`e2e/mock-mealdb/server.mjs`:** Add parallel-safe `transient-error-*` and `slow-search-*` (`650ms` delay) triggers on `search.php` and transient `9999*` numeric ID triggers on `lookup.php`.
   - **`e2e/helpers.ts`:** Add `/does-not-exist` (`404`) to `AXE_AUDIT_ROUTES` for both JS and no-JS WCAG 2.2 AA audits.
   - **`e2e/recipe-finder.spec.ts` & `e2e/recipe-finder.no-js.spec.ts`:** Cover custom `404` page, `/api/health` (`GET` 200, `POST` 405 + `Allow: GET`, `Cache-Control: no-store`), `?from=` open-redirect rejection, transient error recovery via `"Try again"` and `"Clear search and filters"`, `"Previous page"` / numbered page links with `aria-current="page"`, skip-link and `Tab`/`Enter`/`Space` keyboard navigation, scroll and draft search preservation, SSR `Cache-Control` / `Netlify-CDN-Cache-Control` headers, and delayed route-loading feedback (`aria-busy="true"` and `"Loading page..."`).

---

## Verification Gate

Run in order before committing:

1. `npm run lint` — `0` errors, `0` warnings.
2. `npm run typecheck` — `0` errors.
3. `npm run test:coverage` — `30` suites / `218` tests pass, zero `<search>` console warnings, and all `coverageThreshold` gates pass.
4. `npm run build` — production Next.js build succeeds cleanly.
5. `npm run test:e2e` (or `npm run test:e2e:run` after `npm run build`) — all `31` Playwright tests pass with zero WCAG 2.2 AA axe violations.
