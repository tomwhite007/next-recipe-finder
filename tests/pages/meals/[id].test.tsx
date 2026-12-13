import { render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useRouter } from "next/router";
import type { MealDetailDto } from "@/lib/domain/meal";
import MealDetailPage from "@/pages/meals/[id]";

jest.mock("next/head", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock("next/router", () => ({
  useRouter: jest.fn(),
}));

const mockedUseRouter = useRouter as jest.Mock;

function makeMeal(overrides: Partial<MealDetailDto> = {}): MealDetailDto {
  return {
    id: "52772",
    name: "Teriyaki Chicken Casserole",
    category: "Chicken",
    area: "Japanese",
    thumbnail:
      "https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg",
    instructions: [
      "Preheat oven to 350°F.",
      "Bake the chicken until golden and cooked through.",
    ],
    ingredients: [{ ingredient: "Soy Sauce", measure: "3/4 cup" }],
    tags: ["Meat"],
    youtubeUrl: "https://www.youtube.com/watch?v=4aZr5hZXP_s",
    ...overrides,
  };
}

describe("MealDetailPage", () => {
  beforeEach(() => {
    mockedUseRouter.mockReturnValue({
      replace: jest.fn().mockResolvedValue(true),
    });
  });

  it("renders the found state with a single h1, landmarks, ingredients, instructions, and preserved return link", () => {
    render(
      <MealDetailPage
        status="found"
        meal={makeMeal()}
        returnPath="/?search=chicken&page=2"
      />,
    );

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Teriyaki Chicken Casserole");

    expect(
      screen.getByRole("navigation", { name: "Back navigation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to search results" }),
    ).toHaveAttribute("href", "/?search=chicken&page=2");
    expect(
      screen.getByRole("region", { name: "Ingredients" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Instructions" }),
    ).toBeInTheDocument();
  });

  it("renders the not_found state for missing meals with a single h1 and preserved back link", () => {
    render(
      <MealDetailPage
        status="not_found"
        reason="not_found"
        returnPath="/?category=Beef"
      />,
    );

    expect(screen.getByText("Error 404")).toBeInTheDocument();
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Meal Not Found");
    expect(
      screen.getByText(
        "The meal you're looking for doesn't exist or has been removed.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to search results" }),
    ).toHaveAttribute("href", "/?category=Beef");
  });

  it("renders the not_found state for invalid IDs with Back to Home when returnPath is root", () => {
    render(
      <MealDetailPage
        status="not_found"
        reason="invalid_id"
        returnPath="/"
      />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Meal Not Found" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "The meal ID provided is not valid. Please check the link or return to browse recipes.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to Home" }),
    ).toHaveAttribute("href", "/");
  });

  it("renders the error state with a single h1 alert banner, progressive retry and return links, and no technical traces", () => {
    render(
      <MealDetailPage
        status="error"
        errorMessage="We could not load this recipe right now. Please try again shortly."
        retryHref="/meals/52772?from=%2F%3Fsearch%3Dchicken"
        returnPath="/?search=chicken"
      />,
    );

    const alert = screen.getByRole("alert");
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(
      within(alert).getByRole("heading", {
        level: 1,
        name: "Unable to load recipe",
      }),
    ).toBeInTheDocument();
    expect(
      within(alert).getByText(
        "We could not load this recipe right now. Please try again shortly.",
      ),
    ).toBeInTheDocument();
    expect(
      within(alert).getByRole("link", { name: "Try again" }),
    ).toHaveAttribute("href", "/meals/52772?from=%2F%3Fsearch%3Dchicken");
    expect(
      within(alert).getByRole("link", { name: "Back to search results" }),
    ).toHaveAttribute("href", "/?search=chicken");
    expect(screen.queryByText(/Error:|TypeError|at /)).not.toBeInTheDocument();
  });

  it("renders the found state cleanly when category and area are both null", () => {
    render(
      <MealDetailPage
        status="found"
        meal={makeMeal({ category: null, area: null })}
        returnPath="/"
      />,
    );

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Teriyaki Chicken Casserole",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Category:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Cuisine:/)).not.toBeInTheDocument();
  });

  it("sets dynamic document titles and meta descriptions across found, not_found, and error states", () => {
    const getDescription = () =>
      document.head
        .querySelector('meta[name="description"]')
        ?.getAttribute("content");

    const { rerender } = render(
      <MealDetailPage
        status="found"
        meal={makeMeal()}
        returnPath="/"
      />,
    );
    expect(document.title).toBe("Teriyaki Chicken Casserole - Recipe Finder");
    expect(getDescription()).toBe(
      "Learn how to make Teriyaki Chicken Casserole. Chicken recipe from Japanese cuisine. View ingredients, instructions, and video tutorial.",
    );

    rerender(
      <MealDetailPage
        status="found"
        meal={makeMeal({ category: null, area: null, youtubeUrl: null })}
        returnPath="/"
      />,
    );
    expect(document.title).toBe("Teriyaki Chicken Casserole - Recipe Finder");
    expect(getDescription()).toBe(
      "Learn how to make Teriyaki Chicken Casserole. View ingredients and instructions.",
    );

    rerender(
      <MealDetailPage
        status="not_found"
        reason="not_found"
        returnPath="/"
      />,
    );
    expect(document.title).toBe("Meal Not Found - Recipe Finder");

    rerender(
      <MealDetailPage
        status="error"
        errorMessage="We could not load this recipe right now. Please try again shortly."
        retryHref="/meals/52772"
        returnPath="/"
      />,
    );
    expect(document.title).toBe("Unable to Load Recipe - Recipe Finder");
  });
});
