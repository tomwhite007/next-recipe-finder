import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import SearchBar, { RECIPE_SEARCH_FORM_ID } from "@/components/SearchBar";
import { MAX_SEARCH_LENGTH } from "@/lib/schemas/query";

describe("SearchBar", () => {
  it("renders a semantic <search> landmark and progressive GET form without hidden inputs or outline-none", () => {
    const { container } = render(
      <SearchBar
        value="pasta"
        onChange={jest.fn()}
        onSubmit={jest.fn()}
        placeholder="Find recipes..."
      />,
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
    const { container } = render(
      <SearchBar
        value=""
        onChange={jest.fn()}
        onSubmit={jest.fn()}
        formId="custom-search-form"
      />,
    );
    expect(container.querySelector("form#custom-search-form")).not.toBeNull();
  });

  it("invokes onChange while typing and prevents default submit when calling onSubmit", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const onSubmit = jest.fn();

    const { container } = render(
      <SearchBar value="" onChange={onChange} onSubmit={onSubmit} />,
    );

    const input = screen.getByRole("searchbox", { name: "Search for meals" });
    await user.type(input, "abc");
    expect(onChange).toHaveBeenNthCalledWith(1, "a");
    expect(onChange).toHaveBeenNthCalledWith(2, "b");
    expect(onChange).toHaveBeenNthCalledWith(3, "c");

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
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
