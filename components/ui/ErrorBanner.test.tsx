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
});
