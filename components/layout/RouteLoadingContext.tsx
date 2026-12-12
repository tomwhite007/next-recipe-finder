import { createContext, useContext } from "react";

/**
 * Shares the delayed route-loading boolean from {@link Layout} so nested regions
 * (such as search results) can expose `aria-busy` without duplicate router listeners.
 */
export const RouteLoadingContext = createContext<boolean>(false);

/**
 * Returns `true` when a delayed route transition is currently in progress.
 */
export function useIsRouteLoading(): boolean {
  return useContext(RouteLoadingContext);
}
