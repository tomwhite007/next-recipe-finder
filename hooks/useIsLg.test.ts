import { createElement } from "react";
import { act, renderHook } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { LG_MEDIA_QUERY, useIsLg } from "./useIsLg";

type MediaChangeListener = (event: MediaQueryListEvent) => void;

interface MockMediaQueryController {
  setMatches: (nextMatches: boolean) => void;
  getListenerCount: () => number;
  addEventListener: jest.Mock<void, [string, EventListenerOrEventListenerObject]>;
  removeEventListener: jest.Mock<
    void,
    [string, EventListenerOrEventListenerObject]
  >;
}

function installMatchMediaMock(initialMatches: boolean): MockMediaQueryController {
  let matches = initialMatches;
  const listeners = new Set<MediaChangeListener>();

  const addEventListener = jest.fn(
    (event: string, listener: EventListenerOrEventListenerObject) => {
      if (event === "change" && typeof listener === "function") {
        listeners.add(listener as MediaChangeListener);
      }
    },
  );

  const removeEventListener = jest.fn(
    (event: string, listener: EventListenerOrEventListenerObject) => {
      if (event === "change" && typeof listener === "function") {
        listeners.delete(listener as MediaChangeListener);
      }
    },
  );

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: jest.fn((query: string) => ({
      get matches() {
        return matches;
      },
      media: query,
      onchange: null,
      addEventListener,
      removeEventListener,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });

  return {
    setMatches(nextMatches: boolean) {
      matches = nextMatches;
      const event = { matches: nextMatches, media: LG_MEDIA_QUERY } as MediaQueryListEvent;
      for (const listener of listeners) {
        listener(event);
      }
    },
    getListenerCount() {
      return listeners.size;
    },
    addEventListener,
    removeEventListener,
  };
}

function SsrProbe() {
  const isLg = useIsLg();
  return createElement("div", { "data-is-lg": String(isLg) });
}

describe("useIsLg", () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    jest.restoreAllMocks();
  });

  it("falls back to true when window.matchMedia is unavailable", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const { result } = renderHook(() => useIsLg());
    expect(result.current).toBe(true);
  });

  it("reads the initial desktop and mobile viewport snapshots using LG_MEDIA_QUERY", () => {
    installMatchMediaMock(true);
    const desktop = renderHook(() => useIsLg());
    expect(desktop.result.current).toBe(true);
    expect(window.matchMedia).toHaveBeenCalledWith(LG_MEDIA_QUERY);
    desktop.unmount();

    installMatchMediaMock(false);
    const mobile = renderHook(() => useIsLg());
    expect(mobile.result.current).toBe(false);
    expect(window.matchMedia).toHaveBeenCalledWith(LG_MEDIA_QUERY);
    mobile.unmount();
  });

  it("updates reactively on media change events and removes its listener on unmount", () => {
    const controller = installMatchMediaMock(false);
    const { result, unmount } = renderHook(() => useIsLg());

    expect(result.current).toBe(false);
    expect(controller.getListenerCount()).toBe(1);

    act(() => {
      controller.setMatches(true);
    });
    expect(result.current).toBe(true);

    act(() => {
      controller.setMatches(false);
    });
    expect(result.current).toBe(false);

    unmount();
    expect(controller.removeEventListener).toHaveBeenCalledTimes(1);
    expect(controller.getListenerCount()).toBe(0);
  });

  it("defaults to true during SSR renderToStaticMarkup even when client matchMedia is false", () => {
    installMatchMediaMock(false);

    const html = renderToStaticMarkup(createElement(SsrProbe));
    expect(html).toContain('data-is-lg="true"');
  });
});
