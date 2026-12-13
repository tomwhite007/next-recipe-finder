import Head from "next/head";
import ErrorView from "@/components/ui/ErrorView";
import { buildStaticPageTitle } from "@/lib/domain/metadata";

export default function NotFoundPage() {
  return (
    <>
      <Head>
        <title>{buildStaticPageTitle("Page Not Found")}</title>
      </Head>
      <ErrorView
        statusCode={404}
        title="Page Not Found"
        message="Sorry, we couldn't find the page you were looking for. It may have been moved or removed."
      />
    </>
  );
}
