import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { useRouter } from "next/router";
import { RouteLoadingContext } from "@/components/layout/RouteLoadingContext";
import { useIsLg } from "@/hooks/useIsLg";
import type { MealCardDto } from "@/lib/domain/meal";
import Home, { type HomeProps } from "@/pages/index";

jest.mock("next/head", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock("next/router", () => ({
  useRouter: jest.fn(),
}));

jest.mock("@/hooks/useIsLg", () => ({
  useIsLg: jest.fn(),
}));

const mockedUseRouter = useRouter as jest.Mock;
const mockedUseIsLg = useIsLg as jest.Mock;

function makeMeals(count: number): MealCardDto[] {
  return Array.from({ length: count }, (_, index) => ({
    id: String(52000 + index),
    name: `Meal ${index + 1}`,
    thumbnail: `https://www.themealdb.com/images/media/meals/meal-${index + 1}.jpg`,
    category: "Chicken",
    area: "Japanese",
  }));
}

function makeProps(overrides: Partial<HomeProps> = {}): HomeProps {
  return {
    meals: [],
    totalMeals: 0,
    currentPage: 1,
    totalPages: 0,
    categories: ["Beef", "Chicken"],
    areas: ["British", "Japanese"],
    searchQuery: "",
    selectedCategories: [],
    selectedAreas: [],
    hasActiveQuery: false,
    hasRawFilterParams: false,
    currentUrl: "/",
    errorMessage: null,
    metadataErrorMessage: null,
    ...overrides,
  };
}

describe("Home page", () => {
  beforeEach(() => {
    mockedUseRouter.mockReturnValue({
      push: jest.fn().mockResolvedValue(true),
      replace: jest.fn().mockResolvedValue(true),
    });
    mockedUseIsLg.mockReturnValue(true);
  });

  it("renders the default unfiltered state with semantic landmarks, SearchBar, FilterPanel, and EmptyState", () => {
    render(<Home {...makeProps()} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Recipe Finder" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("searchbox", { name: "Search for meals" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "Filter meals" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Search for a meal or use filters to discover recipes!",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(
      screen.queryByRole("list", { name: "Active filters" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "Pagination" }),
    ).not.toBeInTheDocument();
  });

  it("renders paginated meal cards with priority loading on the first row, ?from returnPath, live status, and Pagination", () => {
    const props = makeProps({
      meals: makeMeals(12),
      totalMeals: 25,
      currentPage: 1,
      totalPages: 3,
      searchQuery: "chicken",
      selectedCategories: ["Chicken"],
      hasActiveQuery: true,
      hasRawFilterParams: true,
      currentUrl: "/?search=chicken&category=Chicken",
    });

    render(<Home {...props} />);

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Found 25 meals (Page 1 of 3)",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Found 25 meals (Page 1 of 3)",
    );

    const resultsSection = screen.getByRole("region", {
      name: "Search results",
    });
    const cardsList = within(resultsSection)
      .getAllByRole("list")
      .find((list) => !list.hasAttribute("aria-label"));
    if (!cardsList) {
      throw new Error("Expected meal cards list");
    }

    const items = within(cardsList).getAllByRole("listitem");
    expect(items).toHaveLength(12);

    const images = cardsList.querySelectorAll("img");
    expect(images).toHaveLength(12);
    expect(images[0]).toHaveAttribute("loading", "eager");
    expect(images[2]).toHaveAttribute("loading", "eager");
    expect(images[3]).toHaveAttribute("loading", "lazy");

    expect(within(items[0]).getByRole("link")).toHaveAttribute(
      "href",
      "/meals/52000?from=%2F%3Fsearch%3Dchicken%26category%3DChicken",
    );

    const pagination = screen.getByRole("navigation", { name: "Pagination" });
    expect(within(pagination).getByText("Page 1 of 3")).toBeInTheDocument();
  });

  it("renders singular meal summary without Pagination on a single-page result", () => {
    render(
      <Home
        {...makeProps({
          meals: makeMeals(1),
          totalMeals: 1,
          currentPage: 1,
          totalPages: 1,
          searchQuery: "teriyaki",
          hasActiveQuery: true,
          currentUrl: "/?search=teriyaki",
        })}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Found 1 meal" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "Pagination" }),
    ).not.toBeInTheDocument();
  });

  it("renders filtered EmptyState and FilterPanel Clear all without invalid ActiveFilters pills for unmatched filter params", () => {
    render(
      <Home
        {...makeProps({
          meals: [],
          totalMeals: 0,
          hasActiveQuery: true,
          hasRawFilterParams: true,
          currentUrl: "/",
        })}
      />,
    );

    expect(
      screen.getByText(
        "No meals found. Try adjusting your search or filters.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("No meals found.");
    expect(
      screen.getByRole("link", { name: "Clear all" }),
    ).toHaveAttribute("href", "/");
    expect(
      screen.getByRole("link", { name: "Clear search and filters" }),
    ).toHaveAttribute("href", "/");
    expect(
      screen.queryByRole("list", { name: "Active filters" }),
    ).not.toBeInTheDocument();
  });

  it("renders ErrorBanner when errorMessage is present without rendering EmptyState or meal cards", () => {
    render(
      <Home
        {...makeProps({
          hasActiveQuery: true,
          searchQuery: "curry",
          currentUrl: "/?search=curry",
          errorMessage:
            "We could not load recipes right now. Please try again shortly.",
        })}
      />,
    );

    const alert = screen.getByRole("alert");
    expect(
      within(alert).getByRole("heading", {
        level: 2,
        name: "Unable to load recipes",
      }),
    ).toBeInTheDocument();
    expect(
      within(alert).getByRole("link", { name: "Try again" }),
    ).toHaveAttribute("href", "/?search=curry");
    expect(
      within(alert).getByRole("link", { name: "Clear search and filters" }),
    ).toHaveAttribute("href", "/");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(
      screen.queryByText(/No meals found/i),
    ).not.toBeInTheDocument();
  });

  it("renders partial metadata degradation banner alongside healthy search results", () => {
    render(
      <Home
        {...makeProps({
          meals: makeMeals(2),
          totalMeals: 2,
          currentPage: 1,
          totalPages: 1,
          searchQuery: "chicken",
          hasActiveQuery: true,
          currentUrl: "/?search=chicken",
          metadataErrorMessage:
            "Cuisine filters are temporarily unavailable. You can still search or filter by category.",
        })}
      />,
    );

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Some filters are unavailable",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Found 2 meals" }),
    ).toBeInTheDocument();
  });

  it("sets aria-busy on the Search results region when RouteLoadingContext is true", () => {
    render(
      <RouteLoadingContext.Provider value={true}>
        <Home {...makeProps()} />
      </RouteLoadingContext.Provider>,
    );

    expect(
      screen.getByRole("region", { name: "Search results" }),
    ).toHaveAttribute("aria-busy", "true");
  });

  it("renders paginated summary heading on page 2 and omits reset link when error occurs without active query", () => {
    const { rerender } = render(
      <Home
        {...makeProps({
          meals: makeMeals(3),
          totalMeals: 15,
          currentPage: 2,
          totalPages: 2,
          selectedCategories: ["Chicken"],
          hasActiveQuery: true,
          hasRawFilterParams: true,
          currentUrl: "/?category=Chicken&page=2",
        })}
      />,
    );

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Found 15 meals (Page 2 of 2)",
      }),
    ).toBeInTheDocument();

    rerender(
      <Home
        {...makeProps({
          hasActiveQuery: false,
          currentUrl: "/",
          errorMessage:
            "We could not load recipes right now. Please try again shortly.",
        })}
      />,
    );

    const alert = screen.getByRole("alert");
    expect(
      within(alert).getByRole("link", { name: "Try again" }),
    ).toHaveAttribute("href", "/");
    expect(
      within(alert).queryByRole("link", { name: "Clear search and filters" }),
    ).not.toBeInTheDocument();
  });

  it("navigates with combined draft search and filter selections whilst keeping the results section intact", async () => {
    const user = userEvent.setup();
    const pushMock = jest.fn().mockResolvedValue(true);
    mockedUseRouter.mockReturnValue({
      push: pushMock,
      replace: jest.fn().mockResolvedValue(true),
    });

    render(
      <Home
        {...makeProps({
          meals: makeMeals(2),
          totalMeals: 2,
          currentPage: 1,
          totalPages: 1,
          hasActiveQuery: true,
          currentUrl: "/?search=chicken",
          searchQuery: "chicken",
        })}
      />,
    );

    const searchInput = screen.getByRole("searchbox", {
      name: "Search for meals",
    });
    await user.clear(searchInput);
    await user.type(searchInput, "teriyaki");

    expect(pushMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("checkbox", { name: "Japanese" }));

    expect(pushMock).toHaveBeenCalledWith(
      "/?search=teriyaki&area=Japanese",
      undefined,
      { scroll: false },
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Found 2 meals" }),
    ).toBeInTheDocument();
  });

  it("sets dynamic document titles and meta descriptions across default, filtered, searched, and paginated states", () => {
    const getDescription = () =>
      document.head
        .querySelector('meta[name="description"]')
        ?.getAttribute("content");

    const { rerender } = render(<Home {...makeProps()} />);
    expect(document.title).toBe("Recipe Finder");
    expect(getDescription()).toBe(
      "Search and discover delicious meals from around the world. Browse recipes by category, cuisine, and ingredients.",
    );

    rerender(
      <Home
        {...makeProps({
          selectedCategories: ["Beef", "Chicken"],
          selectedAreas: ["Japanese"],
          hasActiveQuery: true,
          currentPage: 1,
        })}
      />,
    );
    expect(document.title).toBe(
      "Beef, Chicken, Japanese Recipes - Recipe Finder",
    );
    expect(getDescription()).toBe(
      "Search and discover delicious meals from around the world. Browse recipes by category, cuisine, and ingredients.",
    );

    rerender(
      <Home
        {...makeProps({
          searchQuery: "chicken",
          hasActiveQuery: true,
          currentPage: 1,
        })}
      />,
    );
    expect(document.title).toBe("chicken Recipes - Recipe Finder");
    expect(getDescription()).toBe(
      "Search and discover delicious chicken recipes from around the world. Browse recipes by category, cuisine, and ingredients.",
    );

    rerender(
      <Home
        {...makeProps({
          selectedCategories: ["Chicken"],
          hasActiveQuery: true,
          currentPage: 2,
        })}
      />,
    );
    expect(document.title).toBe("Chicken Recipes (Page 2) - Recipe Finder");

    rerender(
      <Home
        {...makeProps({
          hasActiveQuery: true,
          currentPage: 1,
        })}
      />,
    );
    expect(document.title).toBe("Filtered Recipes - Recipe Finder");
  });
});
