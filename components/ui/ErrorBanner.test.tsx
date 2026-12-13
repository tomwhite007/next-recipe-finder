import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useRouter } from "next/router";
import ErrorBanner from "./ErrorBanner";

jest.mock("next/router", () => ({
  useRouter: jest.fn(),
}));

const mockedUseRouter = useRouter as jest.Mock;

describe("ErrorBanner", () => {
  const replaceMock = jest.fn().mockResolvedValue(true);

  beforeEach(() => {
    replaceMock.mockClear();
    mockedUseRouter.mockReturnValue({ replace: replaceMock });
  });

  it("renders an alert landmark with heading, message, and progressive Try again link", () => {
    render(
      <ErrorBanner
        message="We could not load recipes right now."
        retryHref="/?search=chicken"
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Unable to load recipes" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("We could not load recipes right now."),
    ).toBeInTheDocument();

    const retryLink = screen.getByRole("link", { name: "Try again" });
    expect(retryLink).toHaveAttribute("href", "/?search=chicken");
    expect(
      screen.queryByRole("link", { name: "Clear search and filters" }),
    ).not.toBeInTheDocument();
  });

  it("calls router.replace on normal click whilst preserving modifier-key clicks", () => {
    render(
      <ErrorBanner
        title="Custom error title"
        message="Service temporarily unavailable."
        retryHref="/?category=Beef"
        resetHref="/"
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Custom error title" }),
    ).toBeInTheDocument();

    const retryLink = screen.getByRole("link", { name: "Try again" });
    fireEvent.click(retryLink, { ctrlKey: true });
    expect(replaceMock).not.toHaveBeenCalled();

    fireEvent.click(retryLink, { metaKey: true });
    expect(replaceMock).not.toHaveBeenCalled();

    fireEvent.click(retryLink, { button: 0 });
    expect(replaceMock).toHaveBeenCalledWith("/?category=Beef");

    expect(
      screen.getByRole("link", { name: "Clear search and filters" }),
    ).toHaveAttribute("href", "/");
  });

  it("supports headingLevel h1 and custom resetLabel props", () => {
    render(
      <ErrorBanner
        headingLevel="h1"
        title="Unable to load recipe"
        message="We could not load this recipe right now."
        retryHref="/meals/52772?from=%2F%3Fsearch%3Dchicken"
        resetHref="/?search=chicken"
        resetLabel="Back to search results"
      />,
    );

    const heading = screen.getByRole("heading", {
      level: 1,
      name: "Unable to load recipe",
    });
    expect(heading).toHaveClass("text-2xl", "font-bold");
    expect(
      screen.getByRole("link", { name: "Back to search results" }),
    ).toHaveAttribute("href", "/?search=chicken");
  });

  it("defaults retryHref to / when omitted", () => {
    render(<ErrorBanner message="Temporary error." />);

    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute(
      "href",
      "/",
    );
  });
});
