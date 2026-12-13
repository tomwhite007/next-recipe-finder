import type { NextPage, NextPageContext } from "next";
import Head from "next/head";
import ErrorView from "@/components/ui/ErrorView";
import { buildStaticPageTitle } from "@/lib/domain/metadata";

/**
 * Props passed to {@link ErrorPage}. Deliberately excludes raw error objects
 * or stack traces.
 */
export interface ErrorPageProps {
  /** Sanitised HTTP status code for the error response. */
  statusCode: number;
}

const ErrorPage: NextPage<ErrorPageProps> = ({ statusCode }) => {
  const isNotFound = statusCode === 404;
  const title = isNotFound ? "Page Not Found" : "Something Went Wrong";
  const message = isNotFound
    ? "Sorry, we couldn't find the page you were looking for. It may have been moved or removed."
    : "An unexpected error occurred while loading this page. Please return to the homepage and try again.";

  return (
    <>
      <Head>
        <title>{buildStaticPageTitle(title)}</title>
      </Head>
      <ErrorView statusCode={statusCode} title={title} message={message} />
    </>
  );
};

ErrorPage.getInitialProps = ({ res, err }: NextPageContext): ErrorPageProps => {
  const statusCode = res?.statusCode ?? err?.statusCode ?? 500;
  return { statusCode };
};

export default ErrorPage;
