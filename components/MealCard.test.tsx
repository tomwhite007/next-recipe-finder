import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import MealCard from "@/components/MealCard";

describe("MealCard", () => {
  it("links to the meal detail page without ?from when returnPath is omitted or root", () => {
    const { rerender } = render(
      <MealCard
        id="52772"
        name="Teriyaki Chicken Casserole"
        thumbnail="https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg"
      />,
    );

    const link = screen.getByRole("link", {
      name: "Teriyaki Chicken Casserole",
    });
    expect(link).toHaveAttribute("href", "/meals/52772");
    expect(
      screen.getByRole("heading", {
        level: 3,
        name: "Teriyaki Chicken Casserole",
      }),
    ).toBeInTheDocument();

    rerender(
      <MealCard
        id="52772"
        name="Teriyaki Chicken Casserole"
        thumbnail="https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg"
        returnPath="/"
      />,
    );

    expect(
      screen.getByRole("link", { name: "Teriyaki Chicken Casserole" }),
    ).toHaveAttribute("href", "/meals/52772");
  });

  it("encodes non-root returnPath into the ?from query parameter", () => {
    render(
      <MealCard
        id="52772"
        name="Teriyaki Chicken Casserole"
        thumbnail="https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg"
        returnPath="/?search=chicken&page=2"
      />,
    );

    expect(
      screen.getByRole("link", { name: "Teriyaki Chicken Casserole" }),
    ).toHaveAttribute(
      "href",
      "/meals/52772?from=%2F%3Fsearch%3Dchicken%26page%3D2",
    );
  });

  it("renders category and area badges with forced-colors hygiene and omits tags when absent", () => {
    const { container, rerender } = render(
      <MealCard
        id="52772"
        name="Teriyaki Chicken Casserole"
        thumbnail="https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg"
        category="Chicken"
        area="Japanese"
      />,
    );

    const categoryBadge = screen.getByText("Chicken");
    const areaBadge = screen.getByText("Japanese");
    expect(categoryBadge).toHaveClass(
      "bg-blue-100",
      "text-blue-900",
      "border",
      "border-transparent",
    );
    expect(areaBadge).toHaveClass(
      "bg-green-100",
      "text-green-900",
      "border",
      "border-transparent",
    );

    rerender(
      <MealCard
        id="52772"
        name="Teriyaki Chicken Casserole"
        thumbnail="https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg"
        category="Chicken"
        area={null}
      />,
    );

    expect(screen.getByText("Chicken")).toBeInTheDocument();
    expect(screen.queryByText("Japanese")).not.toBeInTheDocument();

    rerender(
      <MealCard
        id="52772"
        name="Teriyaki Chicken Casserole"
        thumbnail="https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg"
        category={null}
        area="Japanese"
      />,
    );

    expect(screen.queryByText("Chicken")).not.toBeInTheDocument();
    expect(screen.getByText("Japanese")).toBeInTheDocument();

    rerender(
      <MealCard
        id="52772"
        name="Teriyaki Chicken Casserole"
        thumbnail="https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg"
        category={null}
        area={null}
      />,
    );

    expect(screen.queryByText("Chicken")).not.toBeInTheDocument();
    expect(screen.queryByText("Japanese")).not.toBeInTheDocument();
    expect(container.querySelectorAll("span")).toHaveLength(0);
  });

  it("renders a uniform fallback surface when thumbnail is null", () => {
    const { container } = render(
      <MealCard id="52772" name="Mystery Dish" thumbnail={null} />,
    );

    expect(screen.getByText("No image available")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Mystery Dish" }),
    ).toBeInTheDocument();
  });

  it("sets loading eager when isPriority is true, lazy by default, and uses empty alt inside the card link", () => {
    const { container, rerender } = render(
      <MealCard
        id="52772"
        name="Teriyaki Chicken Casserole"
        thumbnail="https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg"
      />,
    );

    const lazyImage = container.querySelector("img");
    expect(lazyImage).not.toBeNull();
    expect(lazyImage).toHaveAttribute("alt", "");
    expect(lazyImage).toHaveAttribute("loading", "lazy");
    expect(lazyImage).toHaveAttribute(
      "sizes",
      "(max-width: 639px) 100vw, (max-width: 767px) 50vw, (max-width: 1023px) 33vw, (max-width: 1279px) 38vw, 310px",
    );

    rerender(
      <MealCard
        id="52772"
        name="Teriyaki Chicken Casserole"
        thumbnail="https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg"
        isPriority={true}
      />,
    );

    const eagerImage = container.querySelector("img");
    expect(eagerImage).toHaveAttribute("loading", "eager");
    expect(eagerImage).toHaveAttribute("alt", "");
  });
});
