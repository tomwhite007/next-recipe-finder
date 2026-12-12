import Head from "next/head";
import ErrorView from "@/components/ui/ErrorView";

export default function NotFoundPage() {
  return (
    <>
      <Head>
        <title>Page Not Found | Recipe Finder</title>
      </Head>
      <ErrorView
        statusCode={404}
        title="Page Not Found"
        message="Sorry, we couldn't find the page you were looking for. It may have been moved or removed."
      />
    </>
  );
}
