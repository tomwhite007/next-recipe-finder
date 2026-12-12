import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import LoadingIndicator from "./LoadingIndicator";

describe("LoadingIndicator", () => {
  it("keeps the role=status live region mounted with empty text when idle", () => {
    const { container } = render(<LoadingIndicator isLoading={false} />);

    const status = screen.getByRole("status");
    expect(status).toBeInTheDocument();
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("aria-atomic", "true");
    expect(status).toHaveTextContent("");
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it("announces loading text and renders the decorative progress bar when loading", () => {
    const { container } = render(<LoadingIndicator isLoading={true} />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading page...");
    expect(container.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
  });

  it("supports custom accessible status labels", () => {
    render(
      <LoadingIndicator isLoading={true} label="Updating meal results..." />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Updating meal results...",
    );
  });
});
