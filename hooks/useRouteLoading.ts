import { useEffect, useState } from "react";
import { useRouter } from "next/router";

/** Default delay before showing route-transition loading feedback, avoiding flicker on fast clicks. */
export const ROUTE_LOADING_DELAY_MS = 150;

/**
 * Options for configuring {@link useRouteLoading}.
 */
export interface UseRouteLoadingOptions {
  /** Delay in milliseconds before reporting a route transition as loading. */
  delayMs?: number;
}

/**
 * Tracks Next.js Pages Router navigation state with a debounce delay so fast or
 * cached transitions do not cause visual flicker.
 */
export function useRouteLoading({
  delayMs = ROUTE_LOADING_DELAY_MS,
}: UseRouteLoadingOptions = {}): boolean {
  const router = useRouter();
  const routerEvents = router?.events;
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!routerEvents) {
      return;
    }

    let timerId: ReturnType<typeof setTimeout> | undefined;

    const clearPendingTimer = () => {
      if (timerId !== undefined) {
        clearTimeout(timerId);
        timerId = undefined;
      }
    };

    const handleRouteChangeStart = () => {
      clearPendingTimer();
      timerId = setTimeout(() => {
        timerId = undefined;
        setIsLoading(true);
      }, delayMs);
    };

    const handleRouteChangeEnd = () => {
      clearPendingTimer();
      setIsLoading(false);
    };

    routerEvents.on("routeChangeStart", handleRouteChangeStart);
    routerEvents.on("routeChangeComplete", handleRouteChangeEnd);
    routerEvents.on("routeChangeError", handleRouteChangeEnd);

    return () => {
      clearPendingTimer();
      routerEvents.off("routeChangeStart", handleRouteChangeStart);
      routerEvents.off("routeChangeComplete", handleRouteChangeEnd);
      routerEvents.off("routeChangeError", handleRouteChangeEnd);
    };
  }, [routerEvents, delayMs]);

  return isLoading;
}
