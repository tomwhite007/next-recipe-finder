# Block 3c: `strArea` / `strCountry` Resolution & Trimmed Meal-Name Sorting

**Source Plan:** Follow-up backfill to Blocks 1 and 3 (`docs/Assessment-Plan.md` *TheMealDB API Quirks*, [`docs/themealdb-api-contract.md`](../themealdb-api-contract.md))  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-004](../DECISIONS.md#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication), [ADR-005](../DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis))  
**Requirements Covered:** `REQUIREMENTS.md` 2.1–2.5, 3.2, 5.3, 8.1, General Must Haves (TypeScript)  
**Suggested Commit:** `fix(api): resolve strArea to strCountry for live area filters and trim meal names when sorting`

---

## Goal

Fix two real upstream quirks discovered during extended live TheMealDB probing:

1. **Partial `strArea → strCountry` migration (Option A):** Keep canonical `strArea` demonyms (e.g. `French`, `American`, `Indian`, `Channel Islander`) as user-facing labels and URL query parameters, whilst caching the `strArea → strCountry[]` map from `list.php?a=list` so `filter.php?a=` queries resolve to `strCountry` targets, `filterMeals` matches both `strArea` and `strCountry`, and DTO mappers fall back to `strCountry` when `strArea` is `null`.
2. **Leading whitespace in `strMeal`:** Trim `strMeal` inside `sortMealsByName` so upstream records such as `" Bubble & Squeak"` (`52885`) sort alphabetically under `B` rather than before `A`.

---

## Scope & Non-Goals

- **In scope:** Updating `docs/themealdb-api-contract.md`, `docs/DECISIONS.md` (ADR-004), `docs/Assessment-Plan.md`, `types/meal.ts`, `lib/domain/meal.ts`, `lib/domain/filters.ts`, `lib/services/mealdb.ts`, and their co-located offline unit tests (`*.test.ts`).
- **Out of scope:** Changing user-facing URL parameters to country names (Option B), UI/page components (Blocks 4–7), or live network calls in Jest tests.

---

## Ordered Implementation Steps

1. **Update living documentation & ADR-004:** Record verified `filter.php?a=` demonym-vs-country probe results in `docs/themealdb-api-contract.md`, add an honest live-contract update note to ADR-004 in `docs/DECISIONS.md`, update `TheMealDB API Quirks` and Block 1/3/5–8 notes in `docs/Assessment-Plan.md`, and add a follow-up cross-reference note to `block-1` and `block-3`.
2. **Update `types/meal.ts` & domain helpers (`lib/domain/meal.ts`, `lib/domain/filters.ts`):**
   - Add optional `strCountry?: string | null` to `Meal` and `strArea?: string | null` / `strCountry?: string | null` to `MealSummary`.
   - Fall back to `strCountry` when `strArea` is `null`/blank in `toMealCardDto` and `toMealDetailDto`.
   - Match both `strArea` and `strCountry` in `filterMeals`, and trim `strMeal` inside `sortMealsByName`.
3. **Update `lib/services/mealdb.ts` (Option A):**
   - Retain `strCountry` on validated `Meal` and `strArea`/`strCountry` on `MealSummary` whilst stripping unused upstream keys.
   - Cache `AreaMetadata` (`{ areas, countriesByArea }`) under `CACHE_KEY_PREFIXES.areas` from `list.php?a=list` and resolve `strArea → strCountry[]` on both Path 1 (`search.php` + `filterMeals`) and Path 2 (parallel `filter.php?a=` fan-out).
4. **Add offline regression tests** across `lib/domain/meal.test.ts`, `lib/domain/filters.test.ts`, and `lib/services/mealdb.test.ts`.
5. **Verify via Standing Gate:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `git status --short`.
