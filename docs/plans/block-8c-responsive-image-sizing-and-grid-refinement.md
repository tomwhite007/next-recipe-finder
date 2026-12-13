# Block 8c: Responsive Image Sizing, Detail Header & Search Grid Refinement

**Source Plan:** Follow-up UX & image-sizing refinement pass after Block 8b (`docs/plans/block-8b-coverage-hardening-and-extended-e2e-flows.md`)  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-001](../DECISIONS.md#adr-001-standardise-on-a-light-only-palette), [ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes), [ADR-006](../DECISIONS.md#adr-006-side-by-side-11-recipe-detail-header-matching-themealdbs-700700-image-ceiling))  
**Requirements Covered:** `REQUIREMENTS.md` 3.1–3.2, 5.2–5.3, 8.1, General Must Haves, Bonus Points  
**Suggested Commit:** `feat(ui): align detail hero and tablet grid with TheMealDB 700x700 image ceiling`

---

## Goal

1. **Document TheMealDB's `700×700` image ceiling:** Empirically record `strMealThumb`'s `700×700` maximum resolution and downscale-only suffixes (`/large` → `500×500`, `/medium` → `350×350`, `/small` & `/preview` → `150×150`) in `docs/themealdb-api-contract.md`, and capture the resulting detail header design as ADR-006 in `docs/DECISIONS.md`.
2. **Eliminate detail-page upscaling and vertical cropping:** Replace the full-width `16:9` hero banner in `components/MealDetail.tsx` with a responsive side-by-side `1:1` header (`288×288` on `sm`, `352×352` on `md+`) and a height-capped (`max-h-96`) stacked view below `640px`, pairing `preload` with `fetchPriority="high"` and accurate `sizes`.
3. **Prevent oversized tablet search cards without coupling `MealCard`:** Add an intermediate `md:grid-cols-3 lg:grid-cols-2` step to the homepage meal grid in `pages/index.tsx` (`grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3`) so cards in the `768px–1023px` full-width band stay well below `700` physical pixels while keeping `MealCard` `sizes` simple and layout-agnostic.

---

## Scope & Non-Goals

- **In scope:**
  - `components/MealDetail.tsx` and `components/MealDetail.test.tsx`.
  - `pages/index.tsx` (homepage meal grid column breakpoints).
  - `docs/DECISIONS.md` (ADR-006) and `docs/themealdb-api-contract.md` (Item 7).
- **Out of scope:**
  - Modifying `components/MealCard.tsx` `sizes` (kept viewport-relative and decoupled from page layout maths).
  - Altering `next.config.ts` image configuration or introducing custom CSS Grid `auto-fill` / container-query rules.

---

## Ordered Implementation Steps

1. **Verify and record TheMealDB's image resolution contract:**
   - Confirm across `25` sampled meals (`idMeal` `52769`–`53450`) that the bare `strMealThumb` URL consistently returns `700×700` whilst documented size suffixes only downscale (`/large` → `500×500`, `/medium` → `350×350`, `/small` & `/preview` → `150×150`).
   - Log Item 7 in `docs/themealdb-api-contract.md` and ADR-006 in `docs/DECISIONS.md`.
2. **Update `components/MealDetail.tsx`:**
   - Switch `<header>` to `grid grid-cols-1 sm:grid-cols-[18rem_minmax(0,1fr)] md:grid-cols-[22rem_minmax(0,1fr)]`.
   - Use `aspect-square w-full max-h-96 sm:max-h-none sm:aspect-auto sm:min-h-[18rem] md:min-h-[22rem]` on both the `<Image>` wrapper and the `"No image available"` fallback, and `p-6 sm:p-8 flex flex-col justify-center` on the metadata container.
   - Keep `preload`, add `fetchPriority="high"`, and set `sizes="(max-width: 639px) 100vw, (max-width: 767px) 288px, 352px"`.
3. **Update `components/MealDetail.test.tsx`:**
   - Assert the updated `sizes` string and `fetchpriority="high"` with zero console errors or warnings.
4. **Update `pages/index.tsx`:**
   - Change the results `<ul>` classes from `grid-cols-1 sm:grid-cols-2 xl:grid-cols-3` to `grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3` (`gap-6`).

---

## Verification Gate

Run in order before committing:

1. `npm run lint` — `0` errors, `0` warnings.
2. `npm run typecheck` — `0` errors.
3. `npm run test:coverage` — `30` suites / `218` tests pass and satisfy all `coverageThreshold` gates.
4. `npm run build` — production Next.js build succeeds cleanly.
5. `npm run test:e2e` (or `npm run test:e2e:run` after `npm run build`) — all `31` Playwright tests pass with zero WCAG 2.2 AA axe violations across desktop and `320px` mobile viewports.
