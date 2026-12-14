# TheMealDB Live API Contract

Empirically verified against `https://www.themealdb.com/api/json/v1/1` via live `curl` probes on 2026-12-11.

---

## 1. Overview & HTTP Behaviour

- **Consistent HTTP `200` status:** Every probed endpoint returned HTTP `200 OK`, including empty, unrecognised, zero/negative, and malformed parameters. Empty results and invalid lookup IDs are signalled inside the JSON `meals` envelope (`null` or `"Invalid ID"`) rather than via `4xx` HTTP status codes.
- **Trailing whitespace on list endpoints:** `list.php?c=list` and `list.php?a=list` append `\r\n\r\n` after the closing `}` of the JSON body (handled transparently by `response.json()`).
- **Escaped forward slashes:** Upstream JSON escapes `/` as `\/` in URLs (e.g. `https:\/\/www.themealdb.com\/...`), which standard `JSON.parse()` / `response.json()` decodes cleanly.

---

## 2. Probed Parameter Matrix & Observed Envelopes

| Endpoint & Parameters | HTTP Status | Observed Response Envelope & Notes |
| --- | --- | --- |
| `list.php?c=list` | `200` | `{"meals":[...]}` with 14 objects (`{ "strCategory": string }`): `Beef`, `Breakfast`, `Chicken`, `Dessert`, `Goat`, `Lamb`, `Miscellaneous`, `Pasta`, `Pork`, `Seafood`, `Side`, `Starter`, `Vegan`, `Vegetarian`. |
| `list.php?a=list` | `200` | `{"meals":[...]}` with 194 objects (`{ "strArea": string, "strCountry": string }`). Contains 3 duplicate `strArea` demonyms across separate countries (`Channel Islander` for Guernsey/Jersey, `Congolese` for DR Congo/Republic of the Congo, `Dominican` for Dominica/Dominican Republic), yielding 191 unique areas. Includes multi-word, hyphenated, and comma-separated values (`Antiguan, Barbudan`, `Bosnian, Herzegovinian`, `Central African`, `Costa Rican`, `Guinea-Bissauan`, `Ni-Vanuatu`). `"Unknown"` is absent. |
| `search.php?s=chicken` | `200` | `{"meals":[...]}` with 25 full 54-key meal objects (4 with `strYoutube: ""`, 2 with `strArea: null`, 19 with `strTags: null`, max 20 populated ingredients in `52951` *General Tsos Chicken*, 76 whitespace-only `" "` `strMeasure` slots). |
| `search.php?s=Arrabiata` | `200` | `{"meals":[...]}` with 1 meal (`52771` *Spicy Arrabiata Penne*; `strIngredient9`–`15` are `""`, `strIngredient16`–`20` are `null`, `strMeasure4` is `"1 tin "` with trailing space). |
| `search.php?s=Chicken%20Handi` | `200` | `{"meals":[...]}` with 1 meal (`52795` *Chicken Handi*; `strArea: "India"`, `strCountry: "India"`, `strTags: null`, `strSource: ""`). |
| `search.php?s=` | `200` | `{"meals":[...]}` with 25 full meal objects (default/capped list; includes whitespace-only `" "` `strMeasure` slots on `53322` *Flan*, `53254` *Ezme*, `53139` *Fainá*, `53266` *Falafel*). |
| `search.php?s=zzzznotameal` | `200` | `{"meals":null}` |
| `search.php?s=%26` (`&`) | `200` | `{"meals":null}` |
| `search.php?s=%27` (`'`) | `200` | `{"meals":null}` |
| `filter.php?c=Chicken` | `200` | `{"meals":[...]}` with 81 summary objects, each with 5 keys: `{ strMeal, strMealThumb, idMeal, strArea, strCountry }`. `strArea` is `null` on 15 of 81 items (e.g. `53466` *Belgian Waterzooi Chicken*). |
| `filter.php?c=chicken` | `200` | Identical 81-item array to `filter.php?c=Chicken` (upstream matching is case-insensitive). |
| `filter.php?c=NonExistent` | `200` | `{"meals":null}` |
| `filter.php?c=` | `200` | `{"meals":null}` |
| `filter.php?a=Italian` | `200` | `{"meals":[...]}` with 21 summary objects sharing the same 5-key shape (`{ strMeal, strMealThumb, idMeal, strArea, strCountry }`). |
| `filter.php?a=italian` | `200` | Identical 21-item array to `filter.php?a=Italian` (upstream matching is case-insensitive). |
| `filter.php?a=NonExistent` | `200` | `{"meals":null}` |
| `filter.php?a=` | `200` | `{"meals":null}` |
| `filter.php?a=Indian` vs `filter.php?a=India` | `200` | `filter.php?a=Indian` returned `{"meals":null}`, whereas `filter.php?a=India` returned 15 meals (including `53580` with `strArea: null, strCountry: "India"`). |
| `filter.php?a=French` vs `France`, `American` vs `United States`, `Belgian` vs `Belgium`, `Afghan` vs `Afghanistan`, `Dominican` vs `Dominica` | `200` | All tested demonym queries (`French`, `American`, `Belgian`, `Afghan`, `Dominican`) returned `{"meals":null}`, whereas querying `strCountry` (`France`, `United States`, `Belgium`, `Afghanistan`, `Dominica`) returned the real meals (`filter.php?a=Dominican%20Republic` returned `{"meals":null}`). |
| `filter.php?a=Italy`, `United%20Kingdom`, `Japan`, `Australia` | `200` | Returned the exact same meals as `Italian`, `British`, `Japanese`, and `Australian`, confirming `strCountry` works across both legacy demonym meals and newer/migrated meals. `filter.php?a=British` also includes `"strMeal": " Bubble & Squeak"` (`52885`) with leading whitespace. |
| `lookup.php?i=52772` | `200` | `{"meals":[...]}` with 1 meal (`52772` *Teriyaki Chicken Casserole*; `strIngredient10`–`15: ""`, `strIngredient16`–`20: null`, `strMeasure10`–`15: ""`, `strMeasure16`–`20: null`, `strTags: "Meat,Casserole"`). |
| `lookup.php?i=53466` | `200` | `{"meals":[...]}` with 1 meal (`53466` *Belgian Waterzooi Chicken*; `strArea: null`, `strCountry: "Belgium"`, `strTags: null`, `strYoutube: ""`, `dateModified: "2026-06-26 19:28:54"`, `strSource: "https://junedarville.com/waterzooi.html"`, trailing whitespace on `strMeasure7: "100g "` and `strMeasure10: "1 1/2 cups "`). |
| `lookup.php?i=5309988` | `200` | `{"meals":null}` |
| `lookup.php?i=0` | `200` | `{"meals":null}` |
| `lookup.php?i=-1` | `200` | `{"meals":null}` |
| `lookup.php?i=5309988xxx` | `200` | `{"meals":"Invalid ID"}` |
| `lookup.php?i=` | `200` | `{"meals":"Invalid ID"}` |

---

## 3. Observed Discrepancies & Mitigations

1. **Nullable `strArea` on live meals:** `strArea` is genuinely `null` on newer records (e.g. `53466`, `53530`, and 15 of 81 `filter.php?c=Chicken` items).
   - **Mitigation:** Reconcile nullable core `Meal` fields (`strCategory`, `strArea`, `strInstructions`, `strMealThumb`, `strTags`, `strYoutube`) to `string | null` in `types/meal.ts`, align `MealSummary.strMealThumb` as `string | null`, normalise missing/null values to `null` in `lib/services/mealdb/`, and guard `(meal.strCategory ?? "")` / `(meal.strArea ?? "")` in `lib/domain/filters.ts`.
2. **Extra undocumented upstream fields:** Full meal objects contain 54 keys, adding `strMealAlternate`, `strCountry`, `strSource`, `strImageSource`, `strCreativeCommonsConfirmed`, and `dateModified` beyond the 48 documented fields. `list.php?a=list` adds `strCountry`, and `filter.php` summaries add `strArea` and `strCountry`.
   - **Mitigation:** Validate full meals via `z.looseObject(...)` to inspect dynamic `strIngredient\d+` / `strMeasure\d+` keys and retain `strCountry` as a typed optional field on `Meal` and `MealSummary` (alongside `strArea` on `MealSummary`) while stripping the remaining 5 unneeded upstream meal keys (`strMealAlternate`, `strSource`, `strImageSource`, `strCreativeCommonsConfirmed`, `dateModified`) before caching.
3. **Three empty slot representations and trailing whitespace:** Empty `strIngredient*` and `strMeasure*` slots appear as `""`, `null`, or `" "` (single space), and populated measures frequently carry trailing spaces (e.g. `"1 tin "`, `"100g "`, `"1 1/2 cups "`).
   - **Mitigation:** Dynamically scan `Object.keys(meal)` for `/^strIngredient([1-9]\d*)$/`, sort indices numerically (`1..N`), trim both ingredient and measure strings, skip blank/null/undefined ingredients, and normalise blank measures to `""`.
4. **Duplicate `strArea` values in `list.php?a=list`:** Multiple countries share the same demonym (`Channel Islander`, `Congolese`, `Dominican`).
   - **Mitigation:** Already handled by case-insensitive deduplication in `getAreas()`.
5. **Partial `strArea → strCountry` migration (demonym-vs-country mismatch):** `list.php?a=list` advertises demonyms (`"American"`, `"French"`, `"Indian"`, `"Afghan"`, `"Belgian"`, `"Dominican"`), yet `filter.php?a=<demonym>` returns `{"meals":null}` for these major cuisines while `filter.php?a=<strCountry>` (`United States`, `France`, `India`, `Afghanistan`, `Belgium`, `Dominica`) returns the real meals—and also works for legacy cuisines (`Italy`, `United Kingdom`, `Japan`, `Australia`). On meal records, `strArea` is inconsistently a demonym, a country name, or `null` (`53466`), whereas `strCountry` is populated.
   - **Mitigation:** `getAreas()` keeps canonical `strArea` demonyms as user-facing labels and URL query parameters while caching the `strArea → strCountry[]` map from `list.php?a=list`. `filter.php?a=` queries resolve selected demonyms to their mapped `strCountry` targets (unioning multi-country demonyms such as `Channel Islander`), `filterMeals` matches both `strArea` and `strCountry`, and DTO mappers fall back to `strCountry` when `strArea` is `null`.
6. **Leading whitespace on `strMeal`:** Live `filter.php?a=British` returned `" Bubble & Squeak"` (`52885`).
   - **Mitigation:** Trim `strMeal` inside `sortMealsByName` (in addition to `toMealCardDto` and `toMealDetailDto`) so leading spaces never mis-sort results ahead of `"A..."`.
7. **Meal image resolution ceiling (`700×700`) and downscale-only suffixes (verified 2026-12-13):** Across 25 sampled meals spanning early and recent IDs (`52769`–`53450`), the bare `strMealThumb` URL consistently returns a `700×700` `1:1` JPEG, which is the maximum resolution served by the API. Documented size suffixes only downscale (`/large` → `500×500`, `/medium` → `350×350`, `/small` and `/preview` → `150×150`), and individual uploads vary in source sharpness (e.g. `53281` *Algerian Kefta (Meatballs)* is visibly upscaled at source).
   - **Mitigation (ADR-006):** Always request the bare `strMealThumb` URL through `next/image` (never `/large` or `/preview`), and render a responsive `1:1` side-by-side header in `components/MealDetail.tsx` (`352×352` on `md+`, matching `700×700` at 2× DPR, and full-width flush stacked `aspect-square w-full max-h-96` below `640px` capped at `384px` tall, staying below `700px` CSS width) using `sizes="(max-width: 639px) 100vw, (max-width: 767px) 288px, 352px"`, `loading="eager"`, and `fetchPriority="high"`. See [ADR-006](./DECISIONS.md#adr-006-side-by-side-11-recipe-detail-header-matching-themealdbs-700700-image-ceiling).
8. **Inconsistent `strInstructions` step numbering formats (verified 2026-12-13):** Live recipes vary across single-block prose, `STEP N` headings, `N.` / `N)` / `N-` inline prefixes, and bare standalone numeric lines without trailing punctuation (e.g. `lookup.php?i=52996`, which places `"1"`–`"6"` on their own lines ahead of each paragraph).
   - **Mitigation:** `parseInstructions` in `lib/domain/meal.ts` splits on `\r?\n`, discards blank lines and standalone step headers matching `/^(?:step\s*)?\d+\s*[.):-]?$/i` (including bare numbers without punctuation), strips redundant inline prefixes (`/^(?:step\s*)?\d+\s*[.):-]\s+/i`), and preserves lines beginning with ingredient quantities (e.g. `"200 g cheese goes on top last."`). `components/MealDetail.tsx` then renders multi-step arrays as a semantic `<ol>` and single-block instructions as `<p>`, eliminating duplicate numbering and orphaned numeric lines.

---

## 4. Trimmed Verbatim Sample Payloads

### `list.php?c=list`

```json
{"meals":[{"strCategory":"Beef"},{"strCategory":"Breakfast"},{"strCategory":"Chicken"},{"strCategory":"Dessert"},{"strCategory":"Vegetarian"}]}
```

### `list.php?a=list`

```json
{"meals":[{"strArea":"Afghan","strCountry":"Afghanistan"},{"strArea":"Channel Islander","strCountry":"Guernsey"},{"strArea":"Channel Islander","strCountry":"Jersey"},{"strArea":"British","strCountry":"United Kingdom"}]}
```

### `search.php?s=Arrabiata`

```json
{
  "meals": [
    {
      "idMeal": "52771",
      "strMeal": "Spicy Arrabiata Penne",
      "strMealAlternate": null,
      "strCategory": "Vegetarian",
      "strArea": "Italian",
      "strCountry": "Italy",
      "strInstructions": "Bring a large pot of water to a boil...",
      "strMealThumb": "https:\/\/www.themealdb.com\/images\/media\/meals\/ustsqw1468250014.jpg",
      "strTags": "Pasta,Curry",
      "strYoutube": "https:\/\/www.youtube.com\/watch?v=1IszT_guI08",
      "strIngredient1": "penne rigate",
      "strIngredient4": "chopped tomatoes",
      "strIngredient9": "",
      "strIngredient16": null,
      "strMeasure1": "1 pound",
      "strMeasure4": "1 tin ",
      "strMeasure9": "",
      "strMeasure16": null,
      "strSource": null,
      "strImageSource": null,
      "strCreativeCommonsConfirmed": null,
      "dateModified": null
    }
  ]
}
```

### `filter.php?c=Chicken`

```json
{
  "meals": [
    {
      "strMeal": "15-minute chicken & halloumi burgers",
      "strMealThumb": "https:\/\/www.themealdb.com\/images\/media\/meals\/vdwloy1713225718.jpg",
      "idMeal": "53085",
      "strArea": "United States",
      "strCountry": "United States"
    },
    {
      "strMeal": "Belgian Waterzooi Chicken",
      "strMealThumb": "https:\/\/www.themealdb.com\/images\/media\/meals\/nmxec11782498644.jpg",
      "idMeal": "53466",
      "strArea": null,
      "strCountry": "Belgium"
    }
  ]
}
```

### `lookup.php?i=52772`

```json
{
  "meals": [
    {
      "idMeal": "52772",
      "strMeal": "Teriyaki Chicken Casserole",
      "strMealAlternate": null,
      "strCategory": "Chicken",
      "strArea": "Japanese",
      "strCountry": "Japan",
      "strInstructions": "Preheat oven to 350\u00b0 F...",
      "strMealThumb": "https:\/\/www.themealdb.com\/images\/media\/meals\/wvpsxx1468256321.jpg",
      "strTags": "Meat,Casserole",
      "strYoutube": "https:\/\/www.youtube.com\/watch?v=4aZr5hZXP_s",
      "strIngredient1": "soy sauce",
      "strIngredient9": "brown rice",
      "strIngredient10": "",
      "strIngredient16": null,
      "strMeasure1": "3\/4 cup",
      "strMeasure9": "3 cups",
      "strMeasure10": "",
      "strMeasure16": null,
      "strSource": null,
      "strImageSource": null,
      "strCreativeCommonsConfirmed": null,
      "dateModified": null
    }
  ]
}
```

### `lookup.php?i=53466`

```json
{
  "meals": [
    {
      "idMeal": "53466",
      "strMeal": "Belgian Waterzooi Chicken",
      "strMealAlternate": null,
      "strCategory": "Chicken",
      "strArea": null,
      "strCountry": "Belgium",
      "strInstructions": "Put the chicken, water and one garlic clove in a large saucepan...",
      "strMealThumb": "https:\/\/www.themealdb.com\/images\/media\/meals\/nmxec11782498644.jpg",
      "strTags": null,
      "strYoutube": "",
      "strIngredient1": "Chicken Legs",
      "strIngredient7": "Potatoes",
      "strIngredient10": "Cream",
      "strIngredient16": "",
      "strMeasure1": "1",
      "strMeasure7": "100g ",
      "strMeasure10": "1 1\/2 cups ",
      "strMeasure16": "",
      "strSource": "https:\/\/junedarville.com\/waterzooi.html",
      "strImageSource": null,
      "strCreativeCommonsConfirmed": null,
      "dateModified": "2026-06-26 19:28:54"
    }
  ]
}
```

### Empty & Invalid Lookup Envelopes

```json
{"meals":null}
```

```json
{"meals":"Invalid ID"}
```
