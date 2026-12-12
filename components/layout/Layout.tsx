import Link from "next/link";
import { useRouteLoading } from "@/hooks/useRouteLoading";
import { RouteLoadingContext } from "@/components/layout/RouteLoadingContext";
import LoadingIndicator from "@/components/ui/LoadingIndicator";

/**
 * Props for the {@link Layout} application shell component.
 */
export interface LayoutProps {
  /** Page content rendered inside the main landmark. */
  children: React.ReactNode;
  /** Optional loading-state override for deterministic unit testing. */
  isLoadingOverride?: boolean;
}

/**
 * Shared WCAG 2.2 AA page shell providing the skip link, route-loading
 * indicator, banner header, main content landmark, and footer.
 */
export default function Layout({ children, isLoadingOverride }: LayoutProps) {
  const routeLoading = useRouteLoading();
  const isLoading = isLoadingOverride ?? routeLoading;

  return (
    <div className="min-h-screen flex flex-col bg-surface-subtle text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-blue-700 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg border border-transparent"
      >
        Skip to main content
      </a>

      <LoadingIndicator isLoading={isLoading} />

      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center min-h-11 text-xl font-bold text-gray-900 hover:text-blue-700 transition-colors"
          >
            Recipe Finder
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        aria-busy={isLoading ? "true" : undefined}
        className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8"
      >
        <RouteLoadingContext.Provider value={isLoading}>
          {children}
        </RouteLoadingContext.Provider>
      </main>

      <footer className="bg-white border-t border-gray-200 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-sm text-gray-600 flex flex-wrap items-center justify-between gap-2">
          <p>Recipe Finder</p>
          <p>
            Recipe data provided by{" "}
            <a
              href="https://www.themealdb.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-blue-700 underline hover:text-blue-800"
            >
              TheMealDB
            </a>
            .
          </p>
        </div>
      </footer>
    </div>
  );
}
