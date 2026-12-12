import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { AppProps } from "next/app";
import App from "@/pages/_app";

jest.mock("next/router", () => ({
  useRouter: () => ({
    events: {
      on: jest.fn(),
      off: jest.fn(),
    },
  }),
}));

interface SamplePageProps {
  heading: string;
}

function SamplePage({ heading }: SamplePageProps) {
  return <h1>{heading}</h1>;
}

describe("_app", () => {
  it("wraps page components inside shared Layout landmarks", () => {
    const mockRouter = {} as unknown as AppProps["router"];

    render(
      <App
        Component={SamplePage}
        pageProps={{ heading: "Sample Recipe Page" }}
        router={mockRouter}
      />,
    );

    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Sample Recipe Page" }),
    ).toBeInTheDocument();
  });

  it("does not define getInitialProps so Automatic Static Optimization stays enabled", () => {
    expect(
      (App as { getInitialProps?: unknown }).getInitialProps,
    ).toBeUndefined();
  });
});
