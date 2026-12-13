import { render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import Pagination from "@/components/Pagination";

describe("Pagination", () => {
  it("returns null when totalPages is 1 or fewer", () => {
    const { container, rerender } = render(
      <Pagination currentPage={1} totalPages={1} />,
    );
    expect(container).toBeEmptyDOMElement();

    rerender(<Pagination currentPage={1} totalPages={0} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders Page X of Y indicator and list items inside a Pagination nav landmark", () => {
    render(<Pagination currentPage={2} totalPages={3} />);

    const nav = screen.getByRole("navigation", { name: "Pagination" });
    expect(within(nav).getByText("Page 2 of 3")).toBeInTheDocument();

    const list = within(nav).getByRole("list");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(5);

    const activePageLink = within(list).getByRole("link", { name: "Page 2" });
    expect(activePageLink).toHaveAttribute("aria-current", "page");
    expect(activePageLink).toHaveClass("border", "border-transparent");
  });

  it("preserves search queries and multi-select filters whilst omitting page=1", () => {
    render(
      <Pagination
        currentPage={2}
        totalPages={4}
        searchQuery="chicken"
        selectedCategories={["Chicken", "Seafood"]}
        selectedAreas={["Antiguan, Barbudan", "Japanese"]}
      />,
    );

    expect(
      screen.getByRole("link", { name: "Previous page" }),
    ).toHaveAttribute(
      "href",
      "/?search=chicken&category=Chicken&category=Seafood&area=Antiguan%2C+Barbudan&area=Japanese",
    );

    expect(screen.getByRole("link", { name: "Page 1" })).toHaveAttribute(
      "href",
      "/?search=chicken&category=Chicken&category=Seafood&area=Antiguan%2C+Barbudan&area=Japanese",
    );

    expect(screen.getByRole("link", { name: "Page 3" })).toHaveAttribute(
      "href",
      "/?search=chicken&category=Chicken&category=Seafood&area=Antiguan%2C+Barbudan&area=Japanese&page=3",
    );

    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute(
      "href",
      "/?search=chicken&category=Chicken&category=Seafood&area=Antiguan%2C+Barbudan&area=Japanese&page=3",
    );
  });

  it("renders accessible high-contrast disabled Previous and Next controls at boundaries", () => {
    const { rerender } = render(<Pagination currentPage={1} totalPages={3} />);

    const disabledPrev = screen.getByRole("link", { name: "Previous page" });
    expect(disabledPrev).toHaveAttribute("aria-disabled", "true");
    expect(disabledPrev).not.toHaveAttribute("href");
    expect(disabledPrev).toHaveClass("bg-gray-100", "text-gray-600");

    const enabledNext = screen.getByRole("link", { name: "Next page" });
    expect(enabledNext).toHaveAttribute("href", "/?page=2");

    rerender(<Pagination currentPage={3} totalPages={3} />);

    const enabledPrev = screen.getByRole("link", { name: "Previous page" });
    expect(enabledPrev).toHaveAttribute("href", "/?page=2");

    const disabledNext = screen.getByRole("link", { name: "Next page" });
    expect(disabledNext).toHaveAttribute("aria-disabled", "true");
    expect(disabledNext).not.toHaveAttribute("href");
    expect(disabledNext).toHaveClass("bg-gray-100", "text-gray-600");
  });

  it("clamps out-of-range currentPage and renders ellipsis for large page counts", () => {
    const { rerender } = render(
      <Pagination currentPage={99} totalPages={5} />,
    );

    expect(screen.getByText("Page 5 of 5")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Page 5" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    rerender(<Pagination currentPage={6} totalPages={12} />);

    expect(screen.getByText("Page 6 of 12")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Page 1" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Page 12" })).toBeInTheDocument();
    expect(screen.getAllByText("…")).toHaveLength(2);

    rerender(<Pagination currentPage={1} totalPages={10} />);
    expect(screen.getAllByText("…")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Page 10" })).toBeInTheDocument();

    rerender(<Pagination currentPage={10} totalPages={10} />);
    expect(screen.getAllByText("…")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Page 1" })).toBeInTheDocument();
  });
});
