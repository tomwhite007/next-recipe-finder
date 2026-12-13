import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { useRouter } from "next/router";
import SearchBar, { RECIPE_SEARCH_FORM_ID } from "@/components/SearchBar";
import { MAX_SEARCH_LENGTH } from "@/lib/schemas/query";

jest.mock("next/router", () => ({
  useRouter: jest.fn(),
}));

const mockedUseRouter = useRouter as jest.Mock;

describe("SearchBar", () => {
  const pushMock = jest.fn().mockResolvedValue(true);

  beforeEach(() => {
    pushMock.mockClear();
    mockedUseRouter.mockReturnValue({ push: pushMock });
  });

  it("renders a semantic <search> landmark and progressive GET form without hidden inputs or outline-none", () => {
    const { container } = render(
      <SearchBar searchQuery="pasta" placeholder="Find recipes..." />,
    );

    const searchLandmark = container.querySelector(
      'search[aria-label="Search meals"]',
    );
    expect(searchLandmark).toBeInTheDocument();

    const form = searchLandmark?.querySelector(`form#${RECIPE_SEARCH_FORM_ID}`);
    expect(form).not.toBeNull();
    expect(form).toHaveAttribute("method", "GET");
    expect(form).toHaveAttribute("action", "/");
    expect(form?.querySelector('input[type="hidden"]')).toBeNull();

    const input = screen.getByRole("searchbox", { name: "Search for meals" });
    expect(input).toHaveValue("pasta");
    expect(input).toHaveAttribute("name", "search");
    expect(input).toHaveAttribute("maxLength", String(MAX_SEARCH_LENGTH));
    expect(input).toHaveAttribute("enterKeyHint", "search");
    expect(input).toHaveAttribute("placeholder", "Find recipes...");
    expect(input).not.toHaveClass("outline-none");

    const submitButton = screen.getByRole("button", { name: "Search" });
    expect(submitButton).toHaveAttribute("type", "submit");
  });

  it("supports a custom formId prop", () => {
    const { container } = render(<SearchBar formId="custom-search-form" />);
    expect(container.querySelector("form#custom-search-form")).not.toBeNull();
  });

  it("updates draft input without navigating and navigates with trimmed query on submit", async () => {
    const user = userEvent.setup();
    const { container } = render(<SearchBar />);

    const input = screen.getByRole("searchbox", { name: "Search for meals" });
    await user.type(input, "  ramen  ");

    expect(input).toHaveValue("  ramen  ");
    expect(pushMock).not.toHaveBeenCalled();

    const form = container.querySelector(`form#${RECIPE_SEARCH_FORM_ID}`);
    if (!form) {
      throw new Error("Expected form element");
    }

    const submitEvent = new Event("submit", {
      bubbles: true,
      cancelable: true,
    });
    const notCancelled = fireEvent(form, submitEvent);
    expect(notCancelled).toBe(false);
    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(pushMock).toHaveBeenCalledWith("/?search=ramen", undefined, {
      scroll: false,
    });

    await user.clear(input);
    await user.type(input, "   ");
    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(pushMock).toHaveBeenLastCalledWith("/", undefined, {
      scroll: false,
    });
  });

  it("collects external form={formId} checkbox values via FormData on submit", async () => {
    const user = userEvent.setup();
    render(
      <>
        <SearchBar searchQuery="curry" />
        <input
          type="checkbox"
          name="category"
          value="Chicken"
          form={RECIPE_SEARCH_FORM_ID}
          defaultChecked
        />
        <input
          type="checkbox"
          name="area"
          value="Antiguan, Barbudan"
          form={RECIPE_SEARCH_FORM_ID}
          defaultChecked
        />
      </>,
    );

    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(pushMock).toHaveBeenCalledWith(
      "/?search=curry&category=Chicken&area=Antiguan%2C+Barbudan",
      undefined,
      { scroll: false },
    );
  });

  it("re-synchronises draft search value when searchQuery prop changes externally", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SearchBar searchQuery="soup" />);

    const input = screen.getByRole("searchbox", { name: "Search for meals" });
    await user.clear(input);
    await user.type(input, "unsaved draft");
    expect(input).toHaveValue("unsaved draft");

    rerender(<SearchBar searchQuery="" />);
    expect(input).toHaveValue("");
  });
});
