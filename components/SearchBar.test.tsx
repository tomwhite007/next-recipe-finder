import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import SearchBar from "@/components/SearchBar";

describe("SearchBar", () => {
  it("should render without crashing", () => {
    const { container } = render(<SearchBar />);

    expect(container).toBeInTheDocument();
  });
});
