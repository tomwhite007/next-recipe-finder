import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import ActiveFilters from "./ActiveFilters";

describe("ActiveFilters", () => {
  it("should render without crashing", () => {
    const { container } = render(
      <ActiveFilters selectedCategories={[]} selectedAreas={[]} />
    );

    expect(container).toBeInTheDocument();
  });
});
