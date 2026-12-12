import { useSyncExternalStore } from "react";

/** Media query matching Tailwind CSS `lg` (`min-width: 1024px`) viewports. */
export const LG_MEDIA_QUERY = "(min-width: 1024px)";

function getMediaQueryList(): MediaQueryList | null {
  return typeof globalThis.matchMedia === "function"
    ? globalThis.matchMedia(LG_MEDIA_QUERY)
    : null;
}

function getServerSnapshot(): boolean {
  return true;
}

function getSnapshot(): boolean {
  return getMediaQueryList()?.matches ?? true;
}

function subscribe(onStoreChange: () => void): () => void {
  const mediaQueryList = getMediaQueryList();
  if (!mediaQueryList) {
    return () => {};
  }

  mediaQueryList.addEventListener("change", onStoreChange);

  return () => {
    mediaQueryList.removeEventListener("change", onStoreChange);
  };
}

/**
 * Tracks whether the viewport matches the desktop `lg` breakpoint (`>= 1024px`).
 * Defaults to `true` during SSR so progressive `<details>` disclosures render
 * open without JavaScript and collapse cleanly on smaller mobile viewports.
 */
export function useIsLg(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
