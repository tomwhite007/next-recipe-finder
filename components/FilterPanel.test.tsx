import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import FilterPanel from "@/components/FilterPanel";

describe("FilterPanel", () => {
  it("should render without crashing", () => {
    const { container } = render(
      <FilterPanel categories={[]} areas={[]} />
    );

    expect(container).toBeInTheDocument();
  });
});
