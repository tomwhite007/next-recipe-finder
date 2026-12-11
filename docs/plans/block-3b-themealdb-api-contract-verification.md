# Block 3b: TheMealDB Live API Contract Verification & Dynamic Ingredient Typing

**Source Plan:** Follow-up refinement to Block 3 ([`block-3-themealdb-api-service-layer.md`](./block-3-themealdb-api-service-layer.md))  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes), [ADR-004](../DECISIONS.md#adr-004-two-path-search-and-filter-composition-with-scoped-deduplication), [ADR-005](../DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis))  
**Requirements Covered:** `REQUIREMENTS.md` API Documentation (`https://www.themealdb.com/api.php`), 5.3–5.6, 7.1–7.2, 8.1, General Must Haves (TypeScript)  
**Suggested Commit:** `refactor(api): verify live TheMealDB contract and adopt dynamic ingredient typing`

---

## Goal

Empirically verify real TheMealDB API responses across every endpoint used by the service (`list.php?c=list`, `list.php?a=list`, `search.php?s=...`, `filter.php?c=...`, `filter.php?a=...`, `lookup.php?i=...`) using `curl` across valid, empty, case-variant, URL-encoded, and malformed parameters (`REQUIREMENTS.md` only links to the API documentation and does not specify response schemas).

Record concise verified contract findings and trimmed real payloads in `docs/themealdb-api-contract.md`, then eliminate the hardcoded 41-key / 20-slot ingredient typing across `types/meal.ts`, `lib/domain/meal.ts`, and `lib/services/mealdb.ts` using dynamic template-literal keys supporting `1..N` ingredients/measures, aligning Zod validation and offline regression tests with real upstream payloads.

---

## Scope & Non-Goals

- **In scope:** Live `curl` probing of TheMealDB endpoints during development; documenting verified contracts and sample responses in `docs/themealdb-api-contract.md`; updating `types/meal.ts`, `lib/domain/meal.ts` (plus `lib/domain/meal.test.ts`), and `lib/services/mealdb.ts` (plus `lib/services/mealdb.test.ts`) to support dynamic `1..N` ingredient/measure keys and real payload quirks.
- **Out of scope:** Live network calls inside Jest tests (all unit tests remain 100% offline and deterministic); modifying `lib/cache/serverCache.ts`, React UI components, or Next.js page routes (Blocks 4–7).

---

## Ordered Implementation Steps

### 1. Probe all live TheMealDB endpoints across a parameter matrix via `curl`
- **`list.php?c=list` and `list.php?a=list`:**
  - Verify full item lists, exact property names, casing, trailing whitespace, and edge values (such as `"Unknown"` area or multi-word names).
- **`search.php?s=...`:**
  - Probe multi-match (`chicken`), specific match (`Arrabiata`), empty string (`""`), spaces/URL-encoding (`Chicken Handi`), zero-match (`zzzznotameal`), and special characters (`&`, `'`).
- **`filter.php?c=...` and `filter.php?a=...`:**
  - Probe canonical values (`Chicken`, `Italian`), lowercase variants (`chicken`, `italian`), unrecognised values (`NonExistent`), and empty values (`""`).
- **`lookup.php?i=...`:**
  - Probe multiple real meals with varied profiles (e.g. `52772` mixing `""` and `null` slots, meals with `strTags: null`, meals with empty or missing `strYoutube`, and meals with high ingredient counts), plus non-existent numeric ID (`5309988`), malformed non-numeric ID (`5309988xxx`), empty ID (`""`), and zero/negative IDs (`0`, `-1`).

### 2. Record verified contract and sample payloads in `docs/themealdb-api-contract.md`
- Document exact observed HTTP status codes, response envelopes (`meals: [...]`, `meals: null`, `meals: "Invalid ID"`, or any other non-array payloads), extra upstream fields (`strMealAlternate`, `strCountry`, `strSource`, `strImageSource`, `strCreativeCommonsConfirmed`, `dateModified`), `null` vs `""` vs whitespace quirks, and trimmed verbatim examples per endpoint.
- Explicitly note any discrepancies discovered against Block 1 and Block 3 assumptions so schemas and parsers stay grounded in observed upstream behaviour.

### 3. Replace hardcoded 41-key typing with dynamic `1..N` template-literal keys
- **TypeScript syntax alignment (`typescript-conventions.md`):**
  - Mapped-type `type` syntax (`{ [key in \`key${number}\`]: ... }`) works for `type` aliases, whereas template-literal index signatures work directly inside `interface` (matching the repo's preference for `interface` on object shapes without needing an intersection):
    ```ts
    [key: `strIngredient${number}`]: string | null | undefined;
    [key: `strMeasure${number}`]: string | null | undefined;
    ```
- **Update `types/meal.ts`:**
  - Replace the 40 hardcoded `strIngredient1`–`20` and `strMeasure1`–`20` properties on `interface Meal` with the two template-literal index signatures above, and reconcile nullability on core fields (`strCategory`, `strArea`, `strInstructions`, `strMealThumb`, `strYoutube`, `strTags`) against the live observations from Step 1.
- **Update `lib/domain/meal.ts`:**
  - Update `parseIngredients` to scan `Object.keys(meal)` for `/^strIngredient(\d+)$/`, sort discovered indices numerically (`1..N`), and pair each with `strMeasure${n}`.
  - Remove `IngredientKey`, `MeasureKey`, and the 20-entry `INGREDIENT_MEASURE_KEYS` array.
- **Update `lib/services/mealdb.ts`:**
  - Remove `MealOptionalKey`, `MEAL_OPTIONAL_KEYS`, and the `mealOptionalShape` type assertion.
  - Validate the fixed `Meal` fields using `z.looseObject(...)`, then dynamically validate and extract matching `strIngredient\d+` and `strMeasure\d+` entries (`string | null | undefined` normalised to `string | null`, rejecting non-string values with `INVALID_RESPONSE`), stripping unrelated extra upstream keys (such as `dateModified`) so cached `Meal` objects remain lean and strictly typed.

### 4. Add real-payload regression tests and simplify test fixtures
- Add recorded real-payload fixtures (trimmed/sanitised from Step 1) to `lib/services/mealdb.test.ts` and `lib/domain/meal.test.ts`, covering:
  - Extra upstream fields stripped cleanly without breaking validation.
  - Mixed `""`, `null`, and whitespace-only ingredient/measure slots.
  - Numeric key ordering past index 9 (ensuring `strIngredient10` follows `strIngredient9` rather than sorting lexicographically after `strIngredient1`).
  - Dynamic `>20` ingredient slots (`1..N`) parsed and returned in order.
- Simplify `makeRawMeal` helpers in tests now that `strIngredient3`–`20` and `strMeasure3`–`20` no longer need to be explicitly listed as `null`.

### 5. Verify via Standing Gate
- Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `git status --short`.

---

## Pitfalls & Guardrails

1. **Zod strips unknown keys by default:** `z.object(...)` drops keys not explicitly declared in the schema; use `z.looseObject(...)` (or equivalent) before extracting dynamic `strIngredient\d+` / `strMeasure\d+` entries.
2. **Lexicographic sort pitfall:** Always sort ingredient indices numerically (`Number(match[1])`) so `strIngredient10` orders after `strIngredient9`, never after `strIngredient1`.
3. **Runtime type safety on dynamic keys:** Validate that any present `strIngredient\d+` or `strMeasure\d+` value is `string | null | undefined` so malformed upstream values fail cleanly with `INVALID_RESPONSE`.
4. **DTO stability & offline tests:** Keep `MealCardDto` and `MealDetailDto` contracts unchanged, and keep all Jest tests 100% offline with zero live network calls.
5. **Repo conventions:** Follow `typescript-conventions.md` (`interface` for object shapes, zero `any`) and `uk-english.md` across all docs, code comments, and tests.

---

## Verification Checklist (Standing Gate)

- [ ] `npm run lint` — 0 warnings/errors.
- [ ] `npm run typecheck` (`tsc --noEmit`) — 0 errors.
- [ ] `npm test` — all existing tests plus new real-payload and `1..N` dynamic-ingredient regression tests pass deterministically with zero live network calls.
- [ ] `npm run build` — production build succeeds cleanly.
- [ ] `git status` — confirms only the scoped docs (`docs/plans/block-3b-themealdb-api-contract-verification.md`, `docs/themealdb-api-contract.md`), `types/meal.ts`, `lib/domain/meal.ts`, `lib/domain/meal.test.ts`, `lib/services/mealdb.ts`, and `lib/services/mealdb.test.ts` are added/modified.
