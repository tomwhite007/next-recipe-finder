import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import Layout from "./Layout";
import { useIsRouteLoading } from "./RouteLoadingContext";

jest.mock("next/router", () => ({
  useRouter: () => ({
    events: {
      on: jest.fn(),
      off: jest.fn(),
    },
  }),
}));

function LoadingProbe() {
  const isRouteLoading = useIsRouteLoading();
  return <p>{isRouteLoading ? "Probe: loading" : "Probe: idle"}</p>;
}

describe("Layout", () => {
  it("renders skip link, semantic landmarks, brand link without h1, and footer attribution", () => {
    render(
      <Layout isLoadingOverride={false}>
        <h1>Page Title</h1>
        <LoadingProbe />
      </Layout>,
    );

    const skipLink = screen.getByRole("link", { name: "Skip to main content" });
    expect(skipLink).toHaveAttribute("href", "#main-content");

    const banner = screen.getByRole("banner");
    expect(banner).toBeInTheDocument();

    const brandLink = screen.getByRole("link", { name: "Recipe Finder" });
    expect(brandLink).toHaveAttribute("href", "/");
    // Brand link must not be an <h1> so each route owns its single <h1> inside <main>.
    expect(banner.querySelector("h1")).toBeNull();

    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(main).toHaveAttribute("tabindex", "-1");
    expect(main).not.toHaveAttribute("aria-busy");

    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "TheMealDB" }),
    ).toHaveAttribute("href", "https://www.themealdb.com/");
    expect(screen.getByText("Probe: idle")).toBeInTheDocument();
  });

  it("propagates loading state to aria-busy, live region, and RouteLoadingContext", () => {
    render(
      <Layout isLoadingOverride={true}>
        <LoadingProbe />
      </Layout>,
    );

    expect(screen.getByRole("main")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Loading page...");
    expect(screen.getByText("Probe: loading")).toBeInTheDocument();
  });
});
