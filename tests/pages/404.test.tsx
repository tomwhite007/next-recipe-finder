import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import NotFoundPage from "@/pages/404";

describe("404 page", () => {
  it("renders a single heading, friendly copy, and a Back to Home link", () => {
    const { container } = render(<NotFoundPage />);

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole("heading", { level: 1, name: "Page Not Found" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Error 404")).toBeInTheDocument();
    expect(
      screen.getByText(/couldn't find the page you were looking for/i),
    ).toBeInTheDocument();

    const homeLink = screen.getByRole("link", { name: "Back to Home" });
    expect(homeLink).toHaveAttribute("href", "/");
    expect(container.textContent).not.toMatch(/Error:\s|at\s+\S+\s+\(/);
  });
});
