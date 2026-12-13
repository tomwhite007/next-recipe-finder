import Link from "next/link";

/**
 * Props for the {@link ErrorView} component.
 */
export interface ErrorViewProps {
  /** Optional HTTP status code shown as an accessible badge. */
  statusCode?: number;
  /** Primary page heading describing the error state. */
  title: string;
  /** User-friendly explanation without technical stack details. */
  message: string;
  /** Optional back link target URL (defaults to `"/"`). */
  backHref?: string;
  /** Optional visible label for the back link (defaults to `"Back to Home"`). */
  backLabel?: string;
}

/**
 * Shared light-only error card used by the custom `404`, `_error`, and
 * `/meals/[id]` not-found pages, providing a progressive `<Link>` back to the
 * homepage or preserved search results without requiring JS.
 */
export default function ErrorView({
  statusCode,
  title,
  message,
  backHref = "/",
  backLabel = "Back to Home",
}: ErrorViewProps) {
  return (
    <section
      aria-labelledby="error-view-title"
      className="max-w-lg mx-auto my-8 rounded-lg border border-red-200 bg-red-50/70 p-8 text-center"
    >
      {statusCode !== undefined ? (
        <p className="inline-block mb-3 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wide bg-red-100 text-red-800 border border-transparent">
          Error {statusCode}
        </p>
      ) : null}
      <h1
        id="error-view-title"
        className="text-3xl font-bold text-gray-900 mb-3"
      >
        {title}
      </h1>
      <p className="text-gray-700 mb-6 leading-relaxed">{message}</p>
      <Link
        href={backHref}
        className="inline-flex items-center justify-center min-h-11 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium border border-transparent transition-colors"
      >
        {backLabel}
      </Link>
    </section>
  );
}
