import type { GetServerSideProps } from "next";
import Head from "next/head";
import MealDetail from "@/components/MealDetail";
import ErrorBanner from "@/components/ui/ErrorBanner";
import ErrorView from "@/components/ui/ErrorView";
import { parseMealId, type MealDetailDto } from "@/lib/domain/meal";
import { getMealById } from "@/lib/services/mealdb";
import { getSafeReturnPath } from "@/lib/utils";

/**
 * Serialisable props passed from `getServerSideProps` to {@link MealDetailPage}.
 */
export type MealDetailPageProps =
  | {
      status: "found";
      meal: MealDetailDto;
      returnPath: string;
    }
  | {
      status: "not_found";
      reason: "invalid_id" | "not_found";
      returnPath: string;
    }
  | {
      status: "error";
      errorMessage: string;
      retryHref: string;
      returnPath: string;
    };

const DETAIL_CACHE_HEADER = "public, s-maxage=60, stale-while-revalidate=300";
const DETAIL_CDN_CACHE_HEADER =
  "public, durable, s-maxage=60, stale-while-revalidate=300";

function buildMealDescription(meal: MealDetailDto): string {
  const details = [meal.area, meal.category].filter(
    (value): value is string => value !== null,
  );
  if (details.length > 0) {
    return `${meal.name} (${details.join(" · ")}) recipe with ingredients and step-by-step instructions.`;
  }
  return `${meal.name} recipe with ingredients and step-by-step cooking instructions.`;
}

function buildRetryHref(id: string, returnPath: string): string {
  const baseHref = `/meals/${encodeURIComponent(id)}`;
  return returnPath !== "/"
    ? `${baseHref}?from=${encodeURIComponent(returnPath)}`
    : baseHref;
}

/**
 * Resolves and validates the requested meal ID on the server, fetching the
 * recipe detail DTO and configuring HTTP status codes and cache headers.
 */
export const getServerSideProps: GetServerSideProps<MealDetailPageProps> = async (
  context,
) => {
  const rawId = Array.isArray(context.params?.id)
    ? undefined
    : context.params?.id;
  const returnPath = getSafeReturnPath(context.query.from);
  const validId = parseMealId(rawId);

  if (validId === null) {
    context.res.statusCode = 404;
    context.res.setHeader("Cache-Control", "no-store");
    return {
      props: {
        status: "not_found",
        reason: "invalid_id",
        returnPath,
      },
    };
  }

  const result = await getMealById(validId);

  if (result.ok) {
    context.res.setHeader("Cache-Control", DETAIL_CACHE_HEADER);
    context.res.setHeader("Netlify-CDN-Cache-Control", DETAIL_CDN_CACHE_HEADER);
    return {
      props: {
        status: "found",
        meal: result.data,
        returnPath,
      },
    };
  }

  if (
    result.error.code === "INVALID_ID" ||
    result.error.code === "NOT_FOUND"
  ) {
    context.res.statusCode = 404;
    context.res.setHeader("Cache-Control", "no-store");
    return {
      props: {
        status: "not_found",
        reason: result.error.code === "INVALID_ID" ? "invalid_id" : "not_found",
        returnPath,
      },
    };
  }

  context.res.statusCode = 503;
  context.res.setHeader("Cache-Control", "no-store");
  return {
    props: {
      status: "error",
      errorMessage:
        "We could not load this recipe right now. Please try again shortly.",
      retryHref: buildRetryHref(validId, returnPath),
      returnPath,
    },
  };
};

/**
 * SSR recipe detail route rendering the full recipe view, a 404 not-found
 * card, or a progressive retryable error banner whilst keeping a single `<h1>`.
 */
export default function MealDetailPage(props: MealDetailPageProps) {
  if (props.status === "found") {
    const description = buildMealDescription(props.meal);

    return (
      <>
        <Head>
          <title>{`${props.meal.name} | Recipe Finder`}</title>
          <meta name="description" content={description} />
        </Head>
        <MealDetail meal={props.meal} returnPath={props.returnPath} />
      </>
    );
  }

  const backLabel =
    props.returnPath === "/" ? "Back to Home" : "Back to search results";

  if (props.status === "not_found") {
    const message =
      props.reason === "invalid_id"
        ? "The meal ID provided is not valid. Please check the link or return to browse recipes."
        : "The meal you're looking for doesn't exist or has been removed.";

    return (
      <>
        <Head>
          <title>Meal Not Found | Recipe Finder</title>
          <meta name="robots" content="noindex" />
        </Head>
        <ErrorView
          statusCode={404}
          title="Meal Not Found"
          message={message}
          backHref={props.returnPath}
          backLabel={backLabel}
        />
      </>
    );
  }

  return (
    <>
      <Head>
        <title>Unable to Load Recipe | Recipe Finder</title>
      </Head>
      <div className="max-w-2xl mx-auto my-8">
        <ErrorBanner
          headingLevel="h1"
          title="Unable to load recipe"
          message={props.errorMessage}
          retryHref={props.retryHref}
          resetHref={props.returnPath}
          resetLabel={backLabel}
        />
      </div>
    </>
  );
}
