import { render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { renderToStaticMarkup } from "react-dom/server";
import MealDetail from "@/components/MealDetail";
import type { MealDetailDto } from "@/lib/domain/meal";

function makeMeal(overrides: Partial<MealDetailDto> = {}): MealDetailDto {
  return {
    id: "52772",
    name: "Teriyaki Chicken Casserole",
    category: "Chicken",
    area: "Japanese",
    thumbnail:
      "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
    instructions: [
      "Preheat oven to 350°F and lightly grease a baking dish.",
      "Combine soy sauce, water, and brown sugar in a saucepan.",
      "Bake the chicken in the sauce until cooked through.",
    ],
    ingredients: [
      { ingredient: "Soy Sauce", measure: "3/4 cup" },
      { ingredient: "Water", measure: "1/2 cup" },
      { ingredient: "Garlic Powder", measure: "" },
    ],
    tags: ["Meat", "Casserole"],
    youtubeUrl: "https://www.youtube.com/watch?v=4aZr5hZXP_s",
    ...overrides,
  };
}

describe("MealDetail", () => {
  it("renders hero image, heading, metadata badges, tags, ingredients, ordered instructions, and YouTube link", () => {
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    try {
      const { container } = render(
        <MealDetail
          meal={makeMeal()}
          returnPath="/?search=chicken&category=Chicken&page=2"
        />,
      );

      const backNav = screen.getByRole("navigation", {
        name: "Back navigation",
      });
      expect(
        within(backNav).getByRole("link", { name: "Back to search results" }),
      ).toHaveAttribute("href", "/?search=chicken&category=Chicken&page=2");

      expect(
        screen.getByRole("heading", {
          level: 1,
          name: "Teriyaki Chicken Casserole",
        }),
      ).toBeInTheDocument();

      const heroImage = screen.getByRole("img", {
        name: "Teriyaki Chicken Casserole",
      });
      expect(heroImage).toHaveAttribute(
        "sizes",
        "(max-width: 639px) 100vw, (max-width: 767px) 288px, 352px",
      );
      expect(heroImage).toHaveAttribute("loading", "eager");
      expect(heroImage).toHaveAttribute("fetchpriority", "high");

      const categoryText = screen.getByText("Chicken");
      expect(categoryText).toHaveClass(
        "bg-blue-100",
        "text-blue-900",
        "border",
        "border-transparent",
      );

      const areaText = screen.getByText("Japanese");
      expect(areaText).toHaveClass(
        "bg-green-100",
        "text-green-900",
        "border",
        "border-transparent",
      );

      const tagsList = screen.getByRole("list", { name: "Recipe tags" });
      const tagItems = within(tagsList).getAllByRole("listitem");
      expect(tagItems.map((item) => item.textContent)).toEqual([
        "Meat",
        "Casserole",
      ]);

      const ingredientsSection = screen.getByRole("region", {
        name: "Ingredients",
      });
      const ingredientItems =
        within(ingredientsSection).getAllByRole("listitem");
      expect(ingredientItems).toHaveLength(3);
      expect(ingredientItems[0]).toHaveTextContent("Soy Sauce");
      expect(ingredientItems[0]).toHaveTextContent("3/4 cup");
      expect(ingredientItems[2]).toHaveTextContent("Garlic Powder");
      expect(ingredientItems[2].textContent?.trim()).toBe("Garlic Powder");

      const instructionsSection = screen.getByRole("region", {
        name: "Instructions",
      });
      const orderedList = instructionsSection.querySelector("ol");
      expect(orderedList).not.toBeNull();
      const stepItems = within(instructionsSection).getAllByRole("listitem");
      expect(stepItems).toHaveLength(3);
      expect(stepItems[0]).toHaveTextContent(
        "Preheat oven to 350°F and lightly grease a baking dish.",
      );

      const videoSection = screen.getByRole("region", {
        name: "Video Tutorial",
      });
      const youtubeFrame = within(videoSection).getByTitle(
        "Teriyaki Chicken Casserole video tutorial",
      );
      expect(youtubeFrame.tagName).toBe("IFRAME");
      expect(youtubeFrame).toHaveAttribute(
        "src",
        "https://www.youtube-nocookie.com/embed/4aZr5hZXP_s",
      );
      expect(youtubeFrame).toHaveAttribute("loading", "lazy");
      expect(youtubeFrame).toHaveAttribute(
        "referrerpolicy",
        "strict-origin-when-cross-origin",
      );
      expect(youtubeFrame).toHaveAttribute(
        "allow",
        "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
      );
      expect(youtubeFrame).toHaveAttribute("allowfullscreen");

      expect(container.querySelector("article")).toBeInTheDocument();
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it("uses Back to search label when returnPath is root /", () => {
    render(<MealDetail meal={makeMeal()} returnPath="/" />);

    expect(
      screen.getByRole("link", { name: "Back to search" }),
    ).toHaveAttribute("href", "/");
  });

  it("renders a paragraph rather than an ordered list for single-step instructions", () => {
    render(
      <MealDetail
        meal={makeMeal({
          instructions: ["Mix all ingredients together and serve chilled."],
        })}
        returnPath="/"
      />,
    );

    const instructionsSection = screen.getByRole("region", {
      name: "Instructions",
    });
    expect(instructionsSection.querySelector("ol")).toBeNull();
    expect(
      within(instructionsSection).getByText(
        "Mix all ingredients together and serve chilled.",
      ),
    ).toBeInTheDocument();
  });

  it("renders accessible fallbacks and omits optional sections when fields are null or empty", () => {
    const { container } = render(
      <MealDetail
        meal={makeMeal({
          category: null,
          area: null,
          thumbnail: null,
          tags: [],
          ingredients: [],
          instructions: [],
          youtubeUrl: null,
        })}
        returnPath="/"
      />,
    );

    expect(screen.getByText("No image available")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByText(/Category:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Cuisine:/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("list", { name: "Recipe tags" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("No ingredients listed for this recipe."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No cooking instructions available for this recipe."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Video Tutorial" }),
    ).not.toBeInTheDocument();
  });

  it("renders category-only or area-only metadata badges when the other field is null", () => {
    const { rerender } = render(
      <MealDetail
        meal={makeMeal({ category: "Chicken", area: null })}
        returnPath="/"
      />,
    );

    expect(screen.getByText(/Category:/)).toBeInTheDocument();
    expect(screen.queryByText(/Cuisine:/)).not.toBeInTheDocument();

    rerender(
      <MealDetail
        meal={makeMeal({ category: null, area: "Japanese" })}
        returnPath="/"
      />,
    );

    expect(screen.queryByText(/Category:/)).not.toBeInTheDocument();
    expect(screen.getByText(/Cuisine:/)).toBeInTheDocument();
  });

  it("outputs a <noscript> Watch on YouTube fallback link in SSR markup", () => {
    const html = renderToStaticMarkup(
      <MealDetail meal={makeMeal()} returnPath="/" />,
    );

    expect(html).toContain(
      'src="https://www.youtube-nocookie.com/embed/4aZr5hZXP_s"',
    );
    expect(html).toMatch(
      /<noscript><div class="mt-4"><a[^>]*href="https:\/\/www\.youtube\.com\/watch\?v=4aZr5hZXP_s"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>Watch on YouTube/,
    );
  });

  it("falls back directly to the Watch on YouTube link when the YouTube URL is valid but not embeddable", () => {
    render(
      <MealDetail
        meal={makeMeal({
          youtubeUrl: "https://www.youtube.com/playlist?list=PL1234567890",
        })}
        returnPath="/"
      />,
    );

    const videoSection = screen.getByRole("region", {
      name: "Video Tutorial",
    });
    expect(videoSection.querySelector("iframe")).toBeNull();
    const youtubeLink = within(videoSection).getByRole("link", {
      name: /^Watch on YouTube/,
    });
    expect(youtubeLink).toHaveAttribute(
      "href",
      "https://www.youtube.com/playlist?list=PL1234567890",
    );
    expect(youtubeLink).toHaveAttribute("target", "_blank");
    expect(youtubeLink).toHaveAttribute("rel", "noopener noreferrer");
  });
});
