import { useRef } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { useRouter } from "next/router";
import FilterPanel from "@/components/FilterPanel";
import SearchBar, { RECIPE_SEARCH_FORM_ID } from "@/components/SearchBar";
import { useIsLg } from "@/hooks/useIsLg";

jest.mock("next/router", () => ({
  useRouter: jest.fn(),
}));

jest.mock("@/hooks/useIsLg", () => ({
  useIsLg: jest.fn(),
}));

const mockedUseRouter = useRouter as jest.Mock;
const mockedUseIsLg = useIsLg as jest.Mock;

interface FilterFormHarnessProps {
  categories: readonly string[];
  areas: readonly string[];
  initialSearch?: string;
  initialCategories?: readonly string[];
  initialAreas?: readonly string[];
}

function FilterFormHarness({
  categories,
  areas,
  initialSearch = "",
  initialCategories = [],
  initialAreas = [],
}: FilterFormHarnessProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <SearchBar searchQuery={initialSearch} inputRef={searchInputRef} />
      <FilterPanel
        categories={categories}
        areas={areas}
        selectedCategories={initialCategories}
        selectedAreas={initialAreas}
        searchQuery={initialSearch}
        searchInputRef={searchInputRef}
      />
    </>
  );
}

describe("FilterPanel", () => {
  const pushMock = jest.fn().mockResolvedValue(true);

  beforeEach(() => {
    pushMock.mockClear();
    mockedUseRouter.mockReturnValue({ push: pushMock });
    mockedUseIsLg.mockReturnValue(true);
  });

  it("renders semantic <aside>, <fieldset>/<legend> groups, and direct form={formId} on every checkbox", () => {
    render(
      <FilterPanel
        categories={["Beef", "Vegetarian"]}
        areas={["Antiguan, Barbudan", "Italian"]}
        selectedCategories={[]}
        selectedAreas={["Antiguan, Barbudan"]}
      />,
    );

    const aside = screen.getByRole("complementary", { name: "Filter meals" });

    const categoryGroup = within(aside).getByRole("group", { name: "Category" });
    const areaGroup = within(aside).getByRole("group", {
      name: "Cuisine / Area",
    });
    expect(categoryGroup).toHaveAttribute("form", RECIPE_SEARCH_FORM_ID);
    expect(areaGroup).toHaveAttribute("form", RECIPE_SEARCH_FORM_ID);

    const beefCheckbox = within(categoryGroup).getByRole("checkbox", {
      name: "Beef",
    });
    expect(beefCheckbox).toHaveAttribute("form", RECIPE_SEARCH_FORM_ID);
    expect(beefCheckbox).toHaveAttribute("name", "category");
    expect(beefCheckbox).toHaveAttribute("value", "Beef");
    expect(beefCheckbox).not.toBeChecked();

    const areaCheckbox = within(areaGroup).getByRole("checkbox", {
      name: "Antiguan, Barbudan",
    });
    expect(areaCheckbox).toHaveAttribute("form", RECIPE_SEARCH_FORM_ID);
    expect(areaCheckbox).toHaveAttribute("name", "area");
    expect(areaCheckbox).toHaveAttribute("value", "Antiguan, Barbudan");
    expect(areaCheckbox).toBeChecked();
  });

  it("optimistically updates checkboxes and navigates via router.push when clicked", async () => {
    const user = userEvent.setup();

    render(
      <FilterPanel
        categories={["Beef", "Seafood"]}
        areas={["Antiguan, Barbudan", "Italian"]}
        selectedCategories={["Beef"]}
        selectedAreas={[]}
        searchQuery="stew"
      />,
    );

    await user.click(screen.getByRole("checkbox", { name: "Seafood" }));
    expect(screen.getByRole("checkbox", { name: "Seafood" })).toBeChecked();
    expect(pushMock).toHaveBeenLastCalledWith(
      "/?search=stew&category=Beef&category=Seafood",
      undefined,
      { scroll: false },
    );

    await user.click(
      screen.getByRole("checkbox", { name: "Antiguan, Barbudan" }),
    );
    expect(
      screen.getByRole("checkbox", { name: "Antiguan, Barbudan" }),
    ).toBeChecked();
    expect(pushMock).toHaveBeenLastCalledWith(
      "/?search=stew&category=Beef&category=Seafood&area=Antiguan%2C+Barbudan",
      undefined,
      { scroll: false },
    );
  });

  it("preserves draft search text, accumulates rapid filter clicks, and includes optimistic filters on Search submit", async () => {
    const user = userEvent.setup();
    render(
      <FilterFormHarness
        categories={["Chicken", "Seafood"]}
        areas={["Antiguan, Barbudan", "French"]}
        initialSearch="soup"
      />,
    );

    const searchInput = screen.getByRole("searchbox", {
      name: "Search for meals",
    });
    await user.clear(searchInput);
    await user.type(searchInput, "pasta");

    await user.click(
      screen.getByRole("checkbox", { name: "Antiguan, Barbudan" }),
    );
    expect(pushMock).toHaveBeenLastCalledWith(
      "/?search=pasta&area=Antiguan%2C+Barbudan",
      undefined,
      { scroll: false },
    );

    // Toggling another filter before SSR props change preserves both selections and draft search.
    await user.click(screen.getByRole("checkbox", { name: "Chicken" }));
    expect(pushMock).toHaveBeenLastCalledWith(
      "/?search=pasta&category=Chicken&area=Antiguan%2C+Barbudan",
      undefined,
      { scroll: false },
    );

    // Submitting SearchBar reads checked external checkboxes via FormData.
    await user.type(searchInput, " bake");
    await user.click(screen.getByRole("button", { name: "Search" }));
    expect(pushMock).toHaveBeenLastCalledWith(
      "/?search=pasta+bake&category=Chicken&area=Antiguan%2C+Barbudan",
      undefined,
      { scroll: false },
    );
  });

  it("re-synchronises optimistic checkbox state when committed SSR props change externally", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <FilterPanel
        categories={["Beef", "Chicken"]}
        areas={["French"]}
        selectedCategories={["Beef"]}
        selectedAreas={[]}
      />,
    );

    await user.click(screen.getByRole("checkbox", { name: "Chicken" }));
    expect(screen.getByRole("checkbox", { name: "Chicken" })).toBeChecked();

    rerender(
      <FilterPanel
        categories={["Beef", "Chicken"]}
        areas={["French"]}
        selectedCategories={[]}
        selectedAreas={[]}
      />,
    );

    expect(screen.getByRole("checkbox", { name: "Beef" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Chicken" })).not.toBeChecked();
  });

  it("shows Clear all for active or raw filter params and preserves searchQuery in its href", () => {
    const { rerender } = render(
      <FilterPanel
        categories={["Beef"]}
        areas={["Italian"]}
        selectedCategories={[]}
        selectedAreas={[]}
        searchQuery="pasta"
      />,
    );
    expect(screen.queryByRole("link", { name: "Clear all" })).toBeNull();

    rerender(
      <FilterPanel
        categories={["Beef"]}
        areas={["Italian"]}
        selectedCategories={["Beef"]}
        selectedAreas={[]}
        searchQuery="pasta"
      />,
    );
    expect(screen.getByRole("link", { name: "Clear all" })).toHaveAttribute(
      "href",
      "/?search=pasta",
    );

    rerender(
      <FilterPanel
        categories={["Beef"]}
        areas={["Italian"]}
        selectedCategories={[]}
        selectedAreas={[]}
        hasRawFilterParams={true}
      />,
    );
    expect(screen.getByRole("link", { name: "Clear all" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("collapses on mobile viewports, shows active count in summary, and preserves user toggle state across re-renders", () => {
    mockedUseIsLg.mockReturnValue(false);

    const { container, rerender } = render(
      <FilterPanel
        categories={["Beef"]}
        areas={["Italian"]}
        selectedCategories={["Beef"]}
        selectedAreas={[]}
      />,
    );

    const details = container.querySelector("details");
    if (!details) {
      throw new Error("Expected <details> element");
    }

    expect(details).not.toHaveAttribute("open");
    expect(container.querySelector("summary")).toHaveTextContent(
      /^Filters \(1 active\)$/,
    );

    details.open = true;
    fireEvent(details, new Event("toggle"));
    expect(details).toHaveAttribute("open");

    rerender(
      <FilterPanel
        categories={["Beef"]}
        areas={["Italian"]}
        selectedCategories={["Beef"]}
        selectedAreas={["Italian"]}
      />,
    );

    expect(details).toHaveAttribute("open");
    expect(container.querySelector("summary")).toHaveTextContent(
      /^Filters \(2 active\)$/,
    );
  });

  it("outputs <details open> and <noscript> Apply Filters submit button in SSR markup", () => {
    const html = renderToStaticMarkup(
      <FilterPanel
        categories={["Beef"]}
        areas={["Italian"]}
        selectedCategories={[]}
        selectedAreas={[]}
      />,
    );

    expect(html).toContain("<details open");
    expect(html).toMatch(
      /<noscript><button type="submit" form="recipe-search-form"[^>]*>Apply Filters<\/button><\/noscript>/,
    );
  });

  it("renders graceful empty-list messages when categories or areas are empty", () => {
    render(
      <FilterPanel
        categories={[]}
        areas={[]}
        selectedCategories={[]}
        selectedAreas={[]}
      />,
    );

    expect(screen.getByText("No categories available.")).toBeInTheDocument();
    expect(
      screen.getByText("No cuisines or areas available."),
    ).toBeInTheDocument();
  });
});
