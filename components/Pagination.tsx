import Link from "next/link";
import { buildFilterUrl } from "@/lib/utils";

/**
 * Props for the {@link Pagination} component.
 */
export interface PaginationProps {
  /** Current active page number (1-indexed). */
  currentPage: number;
  /** Total number of available pages. */
  totalPages: number;
  /** Optional search query string to preserve in pagination links. */
  searchQuery?: string;
  /** Optional selected category filters to preserve in pagination links. */
  selectedCategories?: readonly string[];
  /** Optional selected area filters to preserve in pagination links. */
  selectedAreas?: readonly string[];
}

/**
 * Generates an ordered list of page numbers and ellipsis markers around `currentPage`.
 */
function getPageNumbers(
  currentPage: number,
  totalPages: number,
): (number | "ellipsis")[] {
  const pages: (number | "ellipsis")[] = [];
  const maxVisible = 7;
  const siblingCount = 2;

  if (totalPages <= maxVisible) {
    for (let i = 1; i <= totalPages; i++) {
      pages.push(i);
    }
    return pages;
  }

  pages.push(1);

  const leftSiblingIndex = Math.max(currentPage - siblingCount, 2);
  const rightSiblingIndex = Math.min(
    currentPage + siblingCount,
    totalPages - 1,
  );

  if (leftSiblingIndex > 2) {
    pages.push("ellipsis");
  }

  for (let i = leftSiblingIndex; i <= rightSiblingIndex; i++) {
    pages.push(i);
  }

  if (rightSiblingIndex < totalPages - 1) {
    pages.push("ellipsis");
  }

  pages.push(totalPages);

  return pages;
}

/**
 * Progressive pagination navigation preserving search queries and multi-select
 * filters via URL links without requiring JavaScript.
 */
export default function Pagination({
  currentPage,
  totalPages,
  searchQuery = "",
  selectedCategories = [],
  selectedAreas = [],
}: PaginationProps) {
  if (totalPages <= 1) {
    return null;
  }

  const safeCurrentPage = Math.min(Math.max(1, Math.trunc(currentPage)), totalPages);
  const pageNumbers = getPageNumbers(safeCurrentPage, totalPages);

  const previousHref =
    safeCurrentPage > 1
      ? buildFilterUrl({
          categories: selectedCategories,
          areas: selectedAreas,
          searchQuery,
          page: safeCurrentPage - 1,
        })
      : undefined;

  const nextHref =
    safeCurrentPage < totalPages
      ? buildFilterUrl({
          categories: selectedCategories,
          areas: selectedAreas,
          searchQuery,
          page: safeCurrentPage + 1,
        })
      : undefined;

  return (
    <nav
      aria-label="Pagination"
      className="mt-10 mb-8 flex flex-col items-center gap-3"
    >
      <p className="text-sm font-medium text-gray-700">
        Page {safeCurrentPage} of {totalPages}
      </p>

      <ul className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
        <li>
          <PaginationPrevious
            href={previousHref}
            disabled={safeCurrentPage <= 1}
          />
        </li>

        {pageNumbers.map((page, index) => {
          if (page === "ellipsis") {
            return (
              <li key={`ellipsis-${index}`} aria-hidden="true">
                <PaginationEllipsis />
              </li>
            );
          }

          const isActive = page === safeCurrentPage;

          return (
            <li key={page}>
              <PaginationLink
                href={buildFilterUrl({
                  categories: selectedCategories,
                  areas: selectedAreas,
                  searchQuery,
                  page,
                })}
                isActive={isActive}
                aria-label={`Page ${page}`}
                aria-current={isActive ? "page" : undefined}
              >
                {page}
              </PaginationLink>
            </li>
          );
        })}

        <li>
          <PaginationNext
            href={nextHref}
            disabled={safeCurrentPage >= totalPages}
          />
        </li>
      </ul>
    </nav>
  );
}

interface PaginationLinkProps {
  href: string;
  isActive?: boolean;
  children: React.ReactNode;
  "aria-label"?: string;
  "aria-current"?: "page";
}

function PaginationLink({
  href,
  isActive = false,
  children,
  ...props
}: PaginationLinkProps) {
  return (
    <Link
      href={href}
      className={`min-w-10 min-h-10 px-2 flex items-center justify-center rounded-md transition-colors font-medium text-sm ${
        isActive
          ? "bg-blue-600 text-white border border-transparent shadow-sm"
          : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400"
      }`}
      {...props}
    >
      {children}
    </Link>
  );
}

function PaginationEllipsis() {
  return (
    <span
      className="min-w-8 min-h-10 flex items-center justify-center text-gray-600 select-none"
      aria-hidden="true"
    >
      &hellip;
    </span>
  );
}

interface PaginationNavigationProps {
  href?: string;
  disabled: boolean;
}

function PaginationPrevious({ href, disabled }: PaginationNavigationProps) {
  if (disabled || !href) {
    return (
      <span
        role="link"
        aria-disabled="true"
        aria-label="Previous page"
        className="inline-flex items-center justify-center gap-1 min-w-[96px] min-h-10 px-3.5 py-2 border border-gray-300 rounded-md bg-gray-100 text-gray-600 cursor-not-allowed font-medium text-sm"
      >
        <span aria-hidden="true">&larr;</span>
        <span>Previous</span>
      </span>
    );
  }

  return (
    <Link
      href={href}
      aria-label="Previous page"
      className="inline-flex items-center justify-center gap-1 min-w-[96px] min-h-10 px-3.5 py-2 border border-gray-300 rounded-md bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400 transition-colors font-medium text-sm"
    >
      <span aria-hidden="true">&larr;</span>
      <span>Previous</span>
    </Link>
  );
}

function PaginationNext({ href, disabled }: PaginationNavigationProps) {
  if (disabled || !href) {
    return (
      <span
        role="link"
        aria-disabled="true"
        aria-label="Next page"
        className="inline-flex items-center justify-center gap-1 min-w-[96px] min-h-10 px-3.5 py-2 border border-gray-300 rounded-md bg-gray-100 text-gray-600 cursor-not-allowed font-medium text-sm"
      >
        <span>Next</span>
        <span aria-hidden="true">&rarr;</span>
      </span>
    );
  }

  return (
    <Link
      href={href}
      aria-label="Next page"
      className="inline-flex items-center justify-center gap-1 min-w-[96px] min-h-10 px-3.5 py-2 border border-gray-300 rounded-md bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400 transition-colors font-medium text-sm"
    >
      <span>Next</span>
      <span aria-hidden="true">&rarr;</span>
    </Link>
  );
}
