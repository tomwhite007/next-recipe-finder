import { act, renderHook } from "@testing-library/react";
import { useRouter } from "next/router";
import {
  ROUTE_LOADING_DELAY_MS,
  useRouteLoading,
} from "./useRouteLoading";

jest.mock("next/router", () => ({
  useRouter: jest.fn(),
}));

type RouterEventHandler = () => void;

interface MockRouterEvents {
  on: jest.Mock<void, [string, RouterEventHandler]>;
  off: jest.Mock<void, [string, RouterEventHandler]>;
  emit: (event: string) => void;
  listenerCount: (event: string) => number;
}

function createMockRouterEvents(): MockRouterEvents {
  const listeners = new Map<string, Set<RouterEventHandler>>();

  return {
    on: jest.fn((event: string, handler: RouterEventHandler) => {
      const set = listeners.get(event) ?? new Set<RouterEventHandler>();
      set.add(handler);
      listeners.set(event, set);
    }),
    off: jest.fn((event: string, handler: RouterEventHandler) => {
      listeners.get(event)?.delete(handler);
    }),
    emit(event: string) {
      for (const handler of listeners.get(event) ?? []) {
        handler();
      }
    },
    listenerCount(event: string) {
      return listeners.get(event)?.size ?? 0;
    },
  };
}

const mockedUseRouter = useRouter as jest.Mock;

describe("useRouteLoading", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it("stays false before the 150ms delay and turns true once elapsed", () => {
    const events = createMockRouterEvents();
    mockedUseRouter.mockReturnValue({ events });

    const { result } = renderHook(() => useRouteLoading());
    expect(result.current).toBe(false);

    act(() => {
      events.emit("routeChangeStart");
    });

    act(() => {
      jest.advanceTimersByTime(ROUTE_LOADING_DELAY_MS - 1);
    });
    expect(result.current).toBe(false);

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current).toBe(true);
  });

  it("resets to false and cancels pending timers on routeChangeComplete and routeChangeError", () => {
    const events = createMockRouterEvents();
    mockedUseRouter.mockReturnValue({ events });

    const { result } = renderHook(() => useRouteLoading());

    // Fast completion before delay should never flash loading=true.
    act(() => {
      events.emit("routeChangeStart");
      jest.advanceTimersByTime(50);
      events.emit("routeChangeComplete");
      jest.advanceTimersByTime(ROUTE_LOADING_DELAY_MS);
    });
    expect(result.current).toBe(false);

    // Slow route that hits loading=true should clear on routeChangeError.
    act(() => {
      events.emit("routeChangeStart");
      jest.advanceTimersByTime(ROUTE_LOADING_DELAY_MS);
    });
    expect(result.current).toBe(true);

    act(() => {
      events.emit("routeChangeError");
    });
    expect(result.current).toBe(false);
  });

  it("debounces rapid consecutive routeChangeStart events", () => {
    const events = createMockRouterEvents();
    mockedUseRouter.mockReturnValue({ events });

    const { result } = renderHook(() => useRouteLoading({ delayMs: 200 }));

    act(() => {
      events.emit("routeChangeStart");
      jest.advanceTimersByTime(150);
      events.emit("routeChangeStart");
      jest.advanceTimersByTime(100);
    });
    expect(result.current).toBe(false);

    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(result.current).toBe(true);
  });

  it("cleans up router listeners and pending timers on unmount", () => {
    const events = createMockRouterEvents();
    mockedUseRouter.mockReturnValue({ events });

    const { unmount } = renderHook(() => useRouteLoading());

    expect(events.listenerCount("routeChangeStart")).toBe(1);
    expect(events.listenerCount("routeChangeComplete")).toBe(1);
    expect(events.listenerCount("routeChangeError")).toBe(1);

    act(() => {
      events.emit("routeChangeStart");
    });

    unmount();

    expect(events.listenerCount("routeChangeStart")).toBe(0);
    expect(events.listenerCount("routeChangeComplete")).toBe(0);
    expect(events.listenerCount("routeChangeError")).toBe(0);

    // Advancing timers after unmount must not throw or warn.
    act(() => {
      jest.advanceTimersByTime(ROUTE_LOADING_DELAY_MS);
    });
  });

  it("stays false safely when router events are unavailable", () => {
    mockedUseRouter.mockReturnValue({});

    const { result } = renderHook(() => useRouteLoading());
    expect(result.current).toBe(false);
  });

  it("preserves listeners and pending timers when router returns a new object with the same events emitter", () => {
    const events = createMockRouterEvents();
    mockedUseRouter.mockImplementation(() => ({ events }));

    const { result, rerender } = renderHook(() => useRouteLoading());

    expect(events.on).toHaveBeenCalledTimes(3);
    expect(events.off).not.toHaveBeenCalled();

    act(() => {
      events.emit("routeChangeStart");
    });

    // Simulate a Next.js navigation returning a fresh router object reference.
    rerender();

    expect(events.on).toHaveBeenCalledTimes(3);
    expect(events.off).not.toHaveBeenCalled();
    expect(result.current).toBe(false);

    act(() => {
      jest.advanceTimersByTime(ROUTE_LOADING_DELAY_MS);
    });
    expect(result.current).toBe(true);
  });
});
