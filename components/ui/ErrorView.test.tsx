import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import ErrorView from "./ErrorView";

describe("ErrorView", () => {
  it("renders status badge, heading, message, and Back to Home link", () => {
    render(
      <ErrorView
        statusCode={404}
        title="Page Not Found"
        message="We could not find that recipe page."
      />,
    );

    expect(screen.getByText("Error 404")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Page Not Found" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("We could not find that recipe page."),
    ).toBeInTheDocument();

    const homeLink = screen.getByRole("link", { name: "Back to Home" });
    expect(homeLink).toHaveAttribute("href", "/");
  });

  it("omits the status badge when statusCode is not provided", () => {
    render(
      <ErrorView
        title="Something Went Wrong"
        message="Please try returning to the homepage."
      />,
    );

    expect(screen.queryByText(/Error \d+/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Something Went Wrong" }),
    ).toBeInTheDocument();
  });

  it("supports custom backHref and backLabel props", () => {
    render(
      <ErrorView
        statusCode={404}
        title="Meal Not Found"
        message="The meal could not be found."
        backHref="/?search=chicken&page=2"
        backLabel="Back to search results"
      />,
    );

    const backLink = screen.getByRole("link", {
      name: "Back to search results",
    });
    expect(backLink).toHaveAttribute("href", "/?search=chicken&page=2");
  });
});
