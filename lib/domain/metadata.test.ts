/** @jest-environment node */

import {
  buildHomeMetadata,
  buildMealDetailMetadata,
  buildStaticPageTitle,
  DEFAULT_META_DESCRIPTION,
  SITE_NAME,
} from "@/lib/domain/metadata";

describe("metadata builders", () => {
  describe("buildStaticPageTitle", () => {
    it("appends the site name with a hyphen separator", () => {
      expect(buildStaticPageTitle("Meal Not Found")).toBe(
        "Meal Not Found - Recipe Finder",
      );
      expect(buildStaticPageTitle("Page Not Found")).toBe(
        "Page Not Found - Recipe Finder",
      );
    });
  });

  describe("buildHomeMetadata", () => {
    it("returns the default site title and description when no query is active", () => {
      expect(
        buildHomeMetadata({
          searchQuery: "",
          selectedCategories: [],
          selectedAreas: [],
          hasActiveQuery: false,
          currentPage: 1,
        }),
      ).toEqual({
        title: SITE_NAME,
        description: DEFAULT_META_DESCRIPTION,
      });
    });

    it("formats single category, single area, and combined multi-select filters", () => {
      expect(
        buildHomeMetadata({
          searchQuery: "",
          selectedCategories: ["Beef"],
          selectedAreas: [],
          hasActiveQuery: true,
          currentPage: 1,
        }),
      ).toEqual({
        title: "Beef Recipes - Recipe Finder",
        description: DEFAULT_META_DESCRIPTION,
      });

      expect(
        buildHomeMetadata({
          searchQuery: "",
          selectedCategories: [],
          selectedAreas: ["Algerian"],
          hasActiveQuery: true,
          currentPage: 1,
        }),
      ).toEqual({
        title: "Algerian Recipes - Recipe Finder",
        description: DEFAULT_META_DESCRIPTION,
      });

      expect(
        buildHomeMetadata({
          searchQuery: "",
          selectedCategories: ["Beef", "Lamb"],
          selectedAreas: ["Algerian"],
          hasActiveQuery: true,
          currentPage: 1,
        }),
      ).toEqual({
        title: "Beef, Lamb, Algerian Recipes - Recipe Finder",
        description: DEFAULT_META_DESCRIPTION,
      });
    });

    it("appends the page suffix on page 2 and beyond for filtered results", () => {
      expect(
        buildHomeMetadata({
          searchQuery: "",
          selectedCategories: ["Chicken"],
          selectedAreas: [],
          hasActiveQuery: true,
          currentPage: 2,
        }),
      ).toEqual({
        title: "Chicken Recipes (Page 2) - Recipe Finder",
        description: DEFAULT_META_DESCRIPTION,
      });
    });

    it("trims search queries, prioritises search over filters in the title, and customises the description", () => {
      expect(
        buildHomeMetadata({
          searchQuery: "  chicken  ",
          selectedCategories: ["Beef"],
          selectedAreas: ["Chinese"],
          hasActiveQuery: true,
          currentPage: 1,
        }),
      ).toEqual({
        title: "chicken Recipes - Recipe Finder",
        description:
          "Search and discover delicious chicken recipes from around the world. Browse recipes by category, cuisine, and ingredients.",
      });

      expect(
        buildHomeMetadata({
          searchQuery: "Chicken",
          selectedCategories: [],
          selectedAreas: [],
          hasActiveQuery: true,
          currentPage: 2,
        }),
      ).toEqual({
        title: "Chicken Recipes (Page 2) - Recipe Finder",
        description:
          "Search and discover delicious Chicken recipes from around the world. Browse recipes by category, cuisine, and ingredients.",
      });
    });

    it("falls back to Filtered Recipes when hasActiveQuery is true without canonical filters or search", () => {
      expect(
        buildHomeMetadata({
          searchQuery: "   ",
          selectedCategories: [],
          selectedAreas: [],
          hasActiveQuery: true,
          currentPage: 1,
        }),
      ).toEqual({
        title: "Filtered Recipes - Recipe Finder",
        description: DEFAULT_META_DESCRIPTION,
      });
    });
  });

  describe("buildMealDetailMetadata", () => {
    it("formats full metadata when category, area, and YouTube URL are present", () => {
      expect(
        buildMealDetailMetadata({
          name: "Beef and Broccoli Stir-Fry",
          category: "Beef",
          area: "Chinese",
          youtubeUrl: "https://www.youtube.com/watch?v=example",
        }),
      ).toEqual({
        title: "Beef and Broccoli Stir-Fry - Recipe Finder",
        description:
          "Learn how to make Beef and Broccoli Stir-Fry. Beef recipe from Chinese cuisine. View ingredients, instructions, and video tutorial.",
      });
    });

    it("omits video tutorial copy when youtubeUrl is null", () => {
      expect(
        buildMealDetailMetadata({
          name: "Belgian Waterzooi Chicken",
          category: "Chicken",
          area: "Belgium",
          youtubeUrl: null,
        }),
      ).toEqual({
        title: "Belgian Waterzooi Chicken - Recipe Finder",
        description:
          "Learn how to make Belgian Waterzooi Chicken. Chicken recipe from Belgium cuisine. View ingredients and instructions.",
      });
    });

    it("handles category-only, area-only, and missing category/area cleanly", () => {
      expect(
        buildMealDetailMetadata({
          name: "Simple Roast",
          category: "Beef",
          area: null,
          youtubeUrl: null,
        }),
      ).toEqual({
        title: "Simple Roast - Recipe Finder",
        description:
          "Learn how to make Simple Roast. Beef recipe. View ingredients and instructions.",
      });

      expect(
        buildMealDetailMetadata({
          name: "Mystery Dish",
          category: null,
          area: "Italian",
          youtubeUrl: "https://www.youtube.com/watch?v=example",
        }),
      ).toEqual({
        title: "Mystery Dish - Recipe Finder",
        description:
          "Learn how to make Mystery Dish. Recipe from Italian cuisine. View ingredients, instructions, and video tutorial.",
      });

      expect(
        buildMealDetailMetadata({
          name: "Plain Broth",
          category: null,
          area: null,
          youtubeUrl: null,
        }),
      ).toEqual({
        title: "Plain Broth - Recipe Finder",
        description:
          "Learn how to make Plain Broth. View ingredients and instructions.",
      });
    });
  });
});
