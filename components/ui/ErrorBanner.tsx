import type { MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/router";

/**
 * Props for the {@link ErrorBanner} component.
 */
export interface ErrorBannerProps {
  /** Heading describing the inline error state. */
  title?: string;
  /** User-friendly explanation without technical stack traces. */
  message: string;
  /** Progressive retry target URL (re-runs `getServerSideProps` on click or full GET without JS). */
  retryHref?: string;
  /** Optional reset link target (e.g. `"/"` when an active query failed). */
  resetHref?: string;
}

/**
 * Accessible inline error banner with a progressive `"Try again"` link that
 * triggers a fresh `GET` navigation without JS and re-runs `getServerSideProps`
 * via `router.replace` when JS is enabled.
 */
export default function ErrorBanner({
  title = "Unable to load recipes",
  message,
  retryHref = "/",
  resetHref,
}: ErrorBannerProps) {
  const router = useRouter();

  const handleRetryClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();
    void router.replace(retryHref);
  };

  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-6">
      <h2 className="text-lg font-semibold text-red-900 mb-2">{title}</h2>
      <p className="text-gray-800 text-sm sm:text-base leading-relaxed">
        {message}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Link
          href={retryHref}
          onClick={handleRetryClick}
          className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium border border-transparent transition-colors"
        >
          Try again
        </Link>
        {resetHref ? (
          <Link
            href={resetHref}
            className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg bg-white hover:bg-gray-50 text-gray-800 text-sm font-medium border border-gray-300 transition-colors"
          >
            Clear search and filters
          </Link>
        ) : null}
      </div>
    </div>
  );
}
