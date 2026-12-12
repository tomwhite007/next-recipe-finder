/**
 * Props for the {@link LoadingIndicator} component.
 */
export interface LoadingIndicatorProps {
  /** Whether a delayed route transition is currently active. */
  isLoading: boolean;
  /** Accessible status message announced via the live region while loading. */
  label?: string;
}

/**
 * Progressive route-loading feedback combining a permanently mounted
 * `role="status"` live region with a zero-CLS fixed top progress bar.
 */
export default function LoadingIndicator({
  isLoading,
  label = "Loading page...",
}: LoadingIndicatorProps) {
  return (
    <>
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {isLoading ? label : ""}
      </div>
      {isLoading ? (
        <div
          aria-hidden="true"
          className="fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-blue-100 pointer-events-none"
        >
          <div className="h-full w-1/3 bg-blue-600 animate-route-progress forced-colors:bg-[Highlight] motion-reduce:animate-none motion-reduce:w-full" />
        </div>
      ) : null}
    </>
  );
}
