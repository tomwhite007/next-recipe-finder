import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import ActiveFilters from "./ActiveFilters";

describe("ActiveFilters", () => {
  it("returns null when no categories or areas are selected", () => {
    const { container } = render(
      <ActiveFilters
        selectedCategories={[]}
        selectedAreas={[]}
        searchQuery="pasta"
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("renders accessible badge links matching visible text with forced-colors and target-size classes", () => {
    render(
      <ActiveFilters
        selectedCategories={["Beef"]}
        selectedAreas={["Italian"]}
      />,
    );

    const list = screen.getByRole("list", { name: "Active filters" });
    expect(list).toBeInTheDocument();

    const beefBadge = screen.getByRole("link", { name: "Remove Category: Beef" });
    expect(beefBadge).toHaveTextContent("Remove Category: Beef");
    expect(beefBadge).toHaveClass("border", "border-transparent", "min-h-8");

    const italianBadge = screen.getByRole("link", {
      name: "Remove Area: Italian",
    });
    expect(italianBadge).toHaveTextContent("Remove Area: Italian");
    expect(italianBadge).toHaveClass(
      "border",
      "border-transparent",
      "min-h-8",
    );

    const clearAllLink = screen.getByRole("link", { name: "Clear all" });
    expect(clearAllLink).toHaveClass("border", "border-transparent", "min-h-8");
    expect(clearAllLink).toHaveAttribute("href", "/");
  });

  it("preserves searchQuery and remaining filters (including comma-containing areas) on every removal link", () => {
    render(
      <ActiveFilters
        selectedCategories={["Beef", "Seafood"]}
        selectedAreas={["Antiguan, Barbudan", "Italian"]}
        searchQuery="curry"
      />,
    );

    expect(
      screen.getByRole("link", { name: "Remove Category: Beef" }),
    ).toHaveAttribute(
      "href",
      "/?search=curry&category=Seafood&area=Antiguan%2C+Barbudan&area=Italian",
    );

    expect(
      screen.getByRole("link", { name: "Remove Area: Antiguan, Barbudan" }),
    ).toHaveAttribute(
      "href",
      "/?search=curry&category=Beef&category=Seafood&area=Italian",
    );

    expect(screen.getByRole("link", { name: "Clear all" })).toHaveAttribute(
      "href",
      "/?search=curry",
    );
  });
});
