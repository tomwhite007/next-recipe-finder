export const CATEGORIES = [
  { strCategory: "Beef" },
  { strCategory: "Chicken" },
  { strCategory: "Dessert" },
  { strCategory: "Seafood" },
  { strCategory: "Vegetarian" },
];

export const AREAS = [
  { strArea: "Antiguan, Barbudan", strCountry: "Antigua and Barbuda" },
  { strArea: "Belgian", strCountry: "Belgium" },
  { strArea: "British", strCountry: "United Kingdom" },
  { strArea: "Channel Islander", strCountry: "Guernsey" },
  { strArea: "Channel Islander", strCountry: "Jersey" },
  { strArea: "French", strCountry: "France" },
  { strArea: "Indian", strCountry: "India" },
  { strArea: "Italian", strCountry: "Italy" },
  { strArea: "Japanese", strCountry: "Japan" },
];

// Live TheMealDB returns {"meals": null} for these migrated demonyms unless resolved to strCountry.
export const MIGRATED_DEMONYMS = new Set(["belgian", "french", "indian"]);

const DEFAULT_INSTRUCTIONS = [
  "Prepare the main ingredients and preheat the pan.",
  "Cook gently with aromatics until tender and richly flavoured.",
  "Serve warm with crusty bread or steamed rice.",
].join("\r\n");

/**
 * Builds a deterministic 54-key meal record matching the live TheMealDB schema.
 */
function createMealRecord(overrides) {
  const slug = overrides.strMeal
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const record = {
    idMeal: overrides.idMeal,
    strMeal: overrides.strMeal,
    strMealAlternate: null,
    strCategory: overrides.strCategory,
    strArea: overrides.strArea === undefined ? null : overrides.strArea,
    strCountry: overrides.strCountry ?? null,
    strInstructions: overrides.strInstructions ?? DEFAULT_INSTRUCTIONS,
    strMealThumb:
      overrides.strMealThumb === undefined
        ? `https://www.themealdb.com/images/media/meals/${slug}.jpg`
        : overrides.strMealThumb,
    strTags: overrides.strTags === undefined ? null : overrides.strTags,
    strYoutube: overrides.strYoutube === undefined ? "" : overrides.strYoutube,
    strSource: overrides.strSource === undefined ? null : overrides.strSource,
    strImageSource: null,
    strCreativeCommonsConfirmed: null,
    dateModified:
      overrides.dateModified === undefined ? null : overrides.dateModified,
  };

  for (let index = 1; index <= 20; index += 1) {
    const fallbackEmpty = index <= 15 ? "" : null;
    const ingredientKey = `strIngredient${index}`;
    const measureKey = `strMeasure${index}`;
    record[ingredientKey] =
      ingredientKey in overrides ? overrides[ingredientKey] : fallbackEmpty;
    record[measureKey] =
      measureKey in overrides ? overrides[measureKey] : fallbackEmpty;
  }

  return record;
}

/**
 * Projects a full meal record to the 5-key summary returned by filter.php.
 */
export function toMealSummary(meal) {
  return {
    idMeal: meal.idMeal,
    strMeal: meal.strMeal,
    strMealThumb: meal.strMealThumb,
    strArea: meal.strArea,
    strCountry: meal.strCountry,
  };
}

export const MEALS = [
  // 15 Chicken meals (Page 1 = 12, Page 2 = 3)
  createMealRecord({
    idMeal: "53501",
    strMeal: "Antiguan Pepperpot Chicken",
    strCategory: "Chicken",
    strArea: "Antiguan, Barbudan",
    strCountry: "Antigua and Barbuda",
    strMealThumb:
      "https://www.themealdb.com/images/media/meals/antiguan01.jpg",
    strIngredient1: "Chicken thighs",
    strMeasure1: "600g",
    strIngredient2: "Spinach",
    strMeasure2: "200g",
  }),
  createMealRecord({
    idMeal: "53466",
    strMeal: "Belgian Waterzooi Chicken",
    strCategory: "Chicken",
    strArea: null,
    strCountry: "Belgium",
    strMealThumb:
      "https://www.themealdb.com/images/media/meals/nmxec11782498644.jpg",
    strTags: null,
    strYoutube: "",
    strSource: "https://junedarville.com/waterzooi.html",
    dateModified: "2026-06-26 19:28:54",
    strIngredient1: "Chicken Legs",
    strMeasure1: "1",
    strIngredient2: " ",
    strMeasure2: " ",
    strIngredient7: "Potatoes",
    strMeasure7: "100g ",
    strIngredient10: "Cream",
    strMeasure10: "1 1/2 cups ",
    strIngredient16: "",
    strMeasure16: "",
  }),
  createMealRecord({
    idMeal: "53505",
    strMeal: "Chicken Alfredo Primavera",
    strCategory: "Chicken",
    strArea: "Italian",
    strCountry: "Italy",
    strIngredient1: "Chicken breast",
    strMeasure1: "400g",
    strIngredient2: "Tagliatelle",
    strMeasure2: "300g",
  }),
  createMealRecord({
    idMeal: "53506",
    strMeal: "Chicken Congee",
    strCategory: "Chicken",
    strArea: "Japanese",
    strCountry: "Japan",
    strIngredient1: "Chicken breast",
    strMeasure1: "250g",
    strIngredient2: "Jasmine rice",
    strMeasure2: "150g",
  }),
  createMealRecord({
    idMeal: "53507",
    strMeal: "Chicken Couscous",
    strCategory: "Chicken",
    strArea: "French",
    strCountry: "France",
    strIngredient1: "Chicken drumsticks",
    strMeasure1: "4",
    strIngredient2: "Couscous",
    strMeasure2: "250g",
  }),
  createMealRecord({
    idMeal: "52795",
    strMeal: "Chicken Handi",
    strCategory: "Chicken",
    strArea: "India",
    strCountry: "India",
    strTags: null,
    strYoutube: "",
    strIngredient1: "Chicken",
    strMeasure1: "1.2 kg",
    strIngredient2: "Tomatoes",
    strMeasure2: "4",
  }),
  createMealRecord({
    idMeal: "53508",
    strMeal: "Chicken Katsu Curry",
    strCategory: "Chicken",
    strArea: "Japanese",
    strCountry: "Japan",
    strIngredient1: "Chicken fillets",
    strMeasure1: "2",
    strIngredient2: "Panko breadcrumbs",
    strMeasure2: "100g",
  }),
  createMealRecord({
    idMeal: "53509",
    strMeal: "Chicken Marengo",
    strCategory: "Chicken",
    strArea: "Italian",
    strCountry: "Italy",
    strIngredient1: "Chicken thighs",
    strMeasure1: "6",
    strIngredient2: "Plum tomatoes",
    strMeasure2: "400g",
  }),
  createMealRecord({
    idMeal: "53510",
    strMeal: "Chicken Parmentier",
    strCategory: "Chicken",
    strArea: "French",
    strCountry: "France",
    strIngredient1: "Shredded chicken",
    strMeasure1: "400g",
    strIngredient2: "Potatoes",
    strMeasure2: "750g",
  }),
  createMealRecord({
    idMeal: "53502",
    strMeal: "Coq au Vin Chicken",
    strCategory: "Chicken",
    strArea: "France",
    strCountry: "France",
    strIngredient1: "Chicken pieces",
    strMeasure1: "1 kg",
    strIngredient2: "Red wine",
    strMeasure2: "500ml",
  }),
  createMealRecord({
    idMeal: "53503",
    strMeal: "Guernsey Chicken Stew",
    strCategory: "Chicken",
    strArea: "Channel Islander",
    strCountry: "Guernsey",
    strIngredient1: "Chicken thighs",
    strMeasure1: "500g",
    strIngredient2: "Carrots",
    strMeasure2: "2",
  }),
  createMealRecord({
    idMeal: "53504",
    strMeal: "Jersey Chicken Pie",
    strCategory: "Chicken",
    strArea: "Channel Islander",
    strCountry: "Jersey",
    strIngredient1: "Roast chicken",
    strMeasure1: "450g",
    strIngredient2: "Shortcrust pastry",
    strMeasure2: "320g",
  }),
  createMealRecord({
    idMeal: "53511",
    strMeal: "Roast Lemon Chicken",
    strCategory: "Chicken",
    strArea: "British",
    strCountry: "United Kingdom",
    strIngredient1: "Whole chicken",
    strMeasure1: "1.5 kg",
    strIngredient2: "Lemon",
    strMeasure2: "1",
  }),
  createMealRecord({
    idMeal: "53512",
    strMeal: "Tandoori Roast Chicken",
    strCategory: "Chicken",
    strArea: "India",
    strCountry: "India",
    strIngredient1: "Chicken legs",
    strMeasure1: "4",
    strIngredient2: "Natural yoghurt",
    strMeasure2: "150g",
  }),
  createMealRecord({
    idMeal: "52772",
    strMeal: "Teriyaki Chicken Casserole",
    strCategory: "Chicken",
    strArea: "Japanese",
    strCountry: "Japan",
    strMealThumb:
      "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
    strTags: "Meat,Casserole",
    strYoutube: "https://www.youtube.com/watch?v=4aZr5hZXP_s",
    strInstructions:
      "STEP 1\r\n1. Preheat oven to 180°C and grease a baking dish.\r\nSTEP 2\r\n2. Simmer soy sauce, brown sugar, and garlic until thickened.\r\nSTEP 3\r\n3. Pour glaze over chicken and bake for 35 minutes.",
    strIngredient1: "Soy sauce",
    strMeasure1: "3/4 cup",
    strIngredient9: "Brown rice",
    strMeasure9: "3 cups",
  }),

  // 7 non-Chicken meals
  createMealRecord({
    idMeal: "53601",
    strMeal: "Belgian Beef Carbonnade",
    strCategory: "Beef",
    strArea: null,
    strCountry: "Belgium",
    strIngredient1: "Chuck steak",
    strMeasure1: "800g",
    strIngredient2: "Onions",
    strMeasure2: "3",
  }),
  createMealRecord({
    idMeal: "53602",
    strMeal: "Antiguan Spiced Beef",
    strCategory: "Beef",
    strArea: "Antiguan, Barbudan",
    strCountry: "Antigua and Barbuda",
    strIngredient1: "Stewing beef",
    strMeasure1: "700g",
    strIngredient2: "Allspice",
    strMeasure2: "1 tsp",
  }),
  createMealRecord({
    idMeal: "53603",
    strMeal: "Classic Crème Brûlée",
    strCategory: "Dessert",
    strArea: "France",
    strCountry: "France",
    strMealThumb: null,
    strTags: null,
    strYoutube: "",
    strInstructions:
      "Whisk egg yolks with caster sugar, fold in warm vanilla cream, bake in a water bath until set, and caramelise the sugar topping before serving.",
    strIngredient1: "Double cream",
    strMeasure1: "500ml",
    strIngredient2: "Egg yolks",
    strMeasure2: "5",
  }),
  createMealRecord({
    idMeal: "53604",
    strMeal: "British Fish Pie",
    strCategory: "Seafood",
    strArea: "British",
    strCountry: "United Kingdom",
    strIngredient1: "Cod fillet",
    strMeasure1: "400g",
    strIngredient2: "Mashed potato",
    strMeasure2: "600g",
  }),
  createMealRecord({
    idMeal: "53605",
    strMeal: "Aubergine Bake",
    strCategory: "Vegetarian",
    strArea: "Italian",
    strCountry: "Italy",
    strIngredient1: "Aubergine",
    strMeasure1: "2",
    strIngredient2: "Mozzarella",
    strMeasure2: "200g",
  }),
  createMealRecord({
    idMeal: "52885",
    strMeal: " Bubble & Squeak",
    strCategory: "Vegetarian",
    strArea: "British",
    strCountry: "United Kingdom",
    strInstructions:
      "Mash leftover boiled potatoes with finely shredded cabbage and fry in a hot skillet until golden and crisp on both sides.",
    strIngredient1: "Potatoes",
    strMeasure1: "500g",
    strIngredient2: "Savoy cabbage",
    strMeasure2: "250g",
  }),
  createMealRecord({
    idMeal: "52771",
    strMeal: "Spicy Arrabiata Penne",
    strCategory: "Vegetarian",
    strArea: "Italian",
    strCountry: "Italy",
    strMealThumb:
      "https://www.themealdb.com/images/media/meals/ustsqw1468250014.jpg",
    strTags: "Pasta,Curry",
    strYoutube: "https://www.youtube.com/watch?v=1IszT_guI08",
    strIngredient1: "Penne rigate",
    strMeasure1: "1 pound",
    strIngredient4: "Chopped tomatoes",
    strMeasure4: "1 tin ",
  }),
];
