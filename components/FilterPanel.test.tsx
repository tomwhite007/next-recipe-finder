import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { useRouter } from "next/router";
import FilterPanel from "@/components/FilterPanel";
import SearchBar, { RECIPE_SEARCH_FORM_ID } from "@/components/SearchBar";
import { useFilterForm } from "@/hooks/useFilterForm";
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
}

function FilterFormHarness({
  categories,
  areas,
  initialSearch = "",
}: FilterFormHarnessProps) {
  const { values, setSearch, toggleCategory, toggleArea, submitSearch } =
    useFilterForm({ initialSearch });

  return (
    <>
      <SearchBar
        value={values.search}
        onChange={setSearch}
        onSubmit={submitSearch}
      />
      <FilterPanel
        categories={categories}
        areas={areas}
        selectedCategories={values.categories}
        selectedAreas={values.areas}
        onToggleCategory={toggleCategory}
        onToggleArea={toggleArea}
        searchQuery={initialSearch}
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
        onToggleCategory={jest.fn()}
        onToggleArea={jest.fn()}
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

  it("invokes onToggleCategory and onToggleArea when checkboxes are clicked", async () => {
    const user = userEvent.setup();
    const onToggleCategory = jest.fn();
    const onToggleArea = jest.fn();

    render(
      <FilterPanel
        categories={["Beef", "Seafood"]}
        areas={["Antiguan, Barbudan", "Italian"]}
        selectedCategories={["Beef"]}
        selectedAreas={[]}
        onToggleCategory={onToggleCategory}
        onToggleArea={onToggleArea}
      />,
    );

    await user.click(screen.getByRole("checkbox", { name: "Seafood" }));
    expect(onToggleCategory).toHaveBeenCalledWith("Seafood");

    await user.click(
      screen.getByRole("checkbox", { name: "Antiguan, Barbudan" }),
    );
    expect(onToggleArea).toHaveBeenCalledWith("Antiguan, Barbudan");
  });

  it("preserves draft search text and accumulates rapid filter clicks when wired via useFilterForm", async () => {
    const user = userEvent.setup();
    render(
      <FilterFormHarness
        categories={["Chicken", "Seafood"]}
        areas={["French"]}
        initialSearch="soup"
      />,
    );

    const searchInput = screen.getByRole("searchbox", {
      name: "Search for meals",
    });
    await user.clear(searchInput);
    await user.type(searchInput, "pasta");

    await user.click(screen.getByRole("checkbox", { name: "French" }));
    expect(pushMock).toHaveBeenLastCalledWith(
      "/?search=pasta&area=French",
      undefined,
      { scroll: false },
    );

    // Toggling another filter before SSR props change preserves both selections and draft search.
    await user.click(screen.getByRole("checkbox", { name: "Chicken" }));
    expect(pushMock).toHaveBeenLastCalledWith(
      "/?search=pasta&category=Chicken&area=French",
      undefined,
      { scroll: false },
    );
  });

  it("shows Clear all for active or raw filter params and preserves searchQuery in its href", () => {
    const { rerender } = render(
      <FilterPanel
        categories={["Beef"]}
        areas={["Italian"]}
        selectedCategories={[]}
        selectedAreas={[]}
        onToggleCategory={jest.fn()}
        onToggleArea={jest.fn()}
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
        onToggleCategory={jest.fn()}
        onToggleArea={jest.fn()}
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
        onToggleCategory={jest.fn()}
        onToggleArea={jest.fn()}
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
        onToggleCategory={jest.fn()}
        onToggleArea={jest.fn()}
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
        onToggleCategory={jest.fn()}
        onToggleArea={jest.fn()}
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
        onToggleCategory={jest.fn()}
        onToggleArea={jest.fn()}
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
        onToggleCategory={jest.fn()}
        onToggleArea={jest.fn()}
      />,
    );

    expect(screen.getByText("No categories available.")).toBeInTheDocument();
    expect(
      screen.getByText("No cuisines or areas available."),
    ).toBeInTheDocument();
  });
});
