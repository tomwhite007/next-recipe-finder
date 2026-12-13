import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import EmptyState from "./EmptyState";

describe("EmptyState", () => {
  it("renders the default discovery prompt without a reset link when no query is active", () => {
    render(<EmptyState />);

    expect(
      screen.getByText(
        "Search for a meal or use filters to discover recipes!",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Clear search and filters" }),
    ).not.toBeInTheDocument();
  });

  it("renders the filtered empty state with a progressive reset link for search or filters", () => {
    const { rerender } = render(<EmptyState searchQuery="pasta" />);

    expect(
      screen.getByText(
        "No meals found. Try adjusting your search or filters.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Clear search and filters" }),
    ).toHaveAttribute("href", "/");

    rerender(<EmptyState selectedCategories={["Beef"]} />);
    expect(
      screen.getByText(
        "No meals found. Try adjusting your search or filters.",
      ),
    ).toBeInTheDocument();

    rerender(<EmptyState selectedAreas={["Italian"]} />);
    expect(
      screen.getByText(
        "No meals found. Try adjusting your search or filters.",
      ),
    ).toBeInTheDocument();
  });

  it("renders the filtered empty state when hasActiveQuery is true despite empty canonical selections", () => {
    render(
      <EmptyState
        searchQuery=""
        selectedCategories={[]}
        selectedAreas={[]}
        hasActiveQuery={true}
      />,
    );

    expect(
      screen.getByText(
        "No meals found. Try adjusting your search or filters.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Clear search and filters" }),
    ).toHaveAttribute("href", "/");
  });
});
