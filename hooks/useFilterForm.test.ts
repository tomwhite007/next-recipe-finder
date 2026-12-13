import { act, renderHook } from "@testing-library/react";
import { useRouter } from "next/router";
import { useFilterForm, type UseFilterFormOptions } from "./useFilterForm";

jest.mock("next/router", () => ({
  useRouter: jest.fn(),
}));

const mockedUseRouter = useRouter as jest.Mock;

describe("useFilterForm", () => {
  const pushMock = jest.fn().mockResolvedValue(true);

  beforeEach(() => {
    pushMock.mockClear();
    mockedUseRouter.mockReturnValue({ push: pushMock });
  });

  it("initialises form values from committed SSR props", () => {
    const { result } = renderHook(() =>
      useFilterForm({
        initialSearch: "pasta",
        initialCategories: ["Beef"],
        initialAreas: ["Italian"],
      }),
    );

    expect(result.current.values).toEqual({
      search: "pasta",
      categories: ["Beef"],
      areas: ["Italian"],
    });
  });

  it("updates draft search without navigating and navigates cleanly on submitSearch", () => {
    const { result } = renderHook(() =>
      useFilterForm({
        initialCategories: ["Seafood"],
        initialAreas: ["Japanese"],
      }),
    );

    act(() => {
      result.current.setSearch("  ramen  ");
    });

    expect(result.current.values.search).toBe("  ramen  ");
    expect(pushMock).not.toHaveBeenCalled();

    act(() => {
      result.current.submitSearch();
    });

    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(pushMock).toHaveBeenCalledWith(
      "/?search=ramen&category=Seafood&area=Japanese",
      undefined,
      { scroll: false },
    );

    act(() => {
      result.current.setSearch("   ");
    });
    act(() => {
      result.current.submitSearch();
    });

    expect(pushMock).toHaveBeenLastCalledWith(
      "/?category=Seafood&area=Japanese",
      undefined,
      { scroll: false },
    );
  });

  it("optimistically accumulates rapid toggles, preserves draft search, and encodes comma-containing areas", () => {
    const { result } = renderHook(() => useFilterForm());

    act(() => {
      result.current.setSearch("stew");
    });

    act(() => {
      result.current.toggleCategory("Beef");
    });
    expect(result.current.values).toEqual({
      search: "stew",
      categories: ["Beef"],
      areas: [],
    });
    expect(pushMock).toHaveBeenLastCalledWith(
      "/?search=stew&category=Beef",
      undefined,
      { scroll: false },
    );

    // Second toggle before SSR props catch up preserves both "Beef" and draft search.
    act(() => {
      result.current.toggleArea("Antiguan, Barbudan");
    });
    expect(result.current.values).toEqual({
      search: "stew",
      categories: ["Beef"],
      areas: ["Antiguan, Barbudan"],
    });
    expect(pushMock).toHaveBeenLastCalledWith(
      "/?search=stew&category=Beef&area=Antiguan%2C+Barbudan",
      undefined,
      { scroll: false },
    );

    act(() => {
      result.current.toggleCategory("Beef");
    });
    expect(result.current.values.categories).toEqual([]);
    expect(pushMock).toHaveBeenLastCalledWith(
      "/?search=stew&area=Antiguan%2C+Barbudan",
      undefined,
      { scroll: false },
    );

    act(() => {
      result.current.toggleArea("Antiguan, Barbudan");
    });
    expect(result.current.values.areas).toEqual([]);
    expect(pushMock).toHaveBeenLastCalledWith("/?search=stew", undefined, {
      scroll: false,
    });
  });

  it("re-synchronises form values when committed SSR props change", () => {
    const initialProps: UseFilterFormOptions = {
      initialSearch: "soup",
      initialCategories: ["Chicken"],
      initialAreas: ["French"],
    };

    const { result, rerender } = renderHook(
      (props: UseFilterFormOptions) => useFilterForm(props),
      { initialProps },
    );

    act(() => {
      result.current.setSearch("unsaved draft");
    });
    expect(result.current.values.search).toBe("unsaved draft");

    // Simulate clicking "Clear all" or navigating via browser history.
    rerender({
      initialSearch: "",
      initialCategories: [],
      initialAreas: [],
    });

    expect(result.current.values).toEqual({
      search: "",
      categories: [],
      areas: [],
    });
  });
});
