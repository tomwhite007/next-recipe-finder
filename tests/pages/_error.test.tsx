import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { NextPageContext } from "next";
import ErrorPage from "@/pages/_error";

function createErrorContext(
  overrides: Partial<Pick<NextPageContext, "res" | "err">>,
): NextPageContext {
  return overrides as unknown as NextPageContext;
}

describe("_error page", () => {
  it("resolves statusCode from res, then err, defaulting to 500 without leaking error details", () => {
    const secretErr = new Error("Database credentials mismatch");
    secretErr.stack = "Error: Database credentials mismatch\n    at secret.ts:42";
    const errWithStatus = Object.assign(secretErr, { statusCode: 502 });

    const fromRes = ErrorPage.getInitialProps?.(
      createErrorContext({
        res: { statusCode: 404 } as NextPageContext["res"],
        err: errWithStatus,
      }),
    );
    expect(fromRes).toEqual({ statusCode: 404 });

    const fromErr = ErrorPage.getInitialProps?.(
      createErrorContext({ err: errWithStatus }),
    );
    expect(fromErr).toEqual({ statusCode: 502 });

    const fallback = ErrorPage.getInitialProps?.(createErrorContext({}));
    expect(fallback).toEqual({ statusCode: 500 });
  });

  it("renders friendly 404 copy when statusCode is 404", () => {
    render(<ErrorPage statusCode={404} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Page Not Found" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Error 404")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to Home" }),
    ).toHaveAttribute("href", "/");
  });

  it("renders friendly generic copy for 500 errors without exposing stack traces", () => {
    const { container } = render(<ErrorPage statusCode={500} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Something Went Wrong" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Error 500")).toBeInTheDocument();
    expect(
      screen.getByText(/unexpected error occurred while loading this page/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to Home" }),
    ).toHaveAttribute("href", "/");
    expect(container.textContent).not.toMatch(/at\s+\S+\s+\(|stack/i);
  });
});
