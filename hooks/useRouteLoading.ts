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
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!router?.events) {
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

    router.events.on("routeChangeStart", handleRouteChangeStart);
    router.events.on("routeChangeComplete", handleRouteChangeEnd);
    router.events.on("routeChangeError", handleRouteChangeEnd);

    return () => {
      clearPendingTimer();
      router.events.off("routeChangeStart", handleRouteChangeStart);
      router.events.off("routeChangeComplete", handleRouteChangeEnd);
      router.events.off("routeChangeError", handleRouteChangeEnd);
    };
  }, [router, delayMs]);

  return isLoading;
}
