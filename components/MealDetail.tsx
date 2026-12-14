import Image from "next/image";
import Link from "next/link";
import { getYoutubeEmbedUrl, type MealDetailDto } from "@/lib/domain/meal";

/**
 * Props for the {@link MealDetail} presentation component.
 */
export interface MealDetailProps {
  /** Sanitised meal detail DTO serialised from `getServerSideProps`. */
  meal: MealDetailDto;
  /** Sanitised return URL (`"/"` or `"/?..."`) for progressive back navigation. */
  returnPath: string;
}

interface YoutubeFallbackLinkProps {
  youtubeUrl: string;
}

function YoutubeFallbackLink({ youtubeUrl }: YoutubeFallbackLinkProps) {
  return (
    <a
      href={youtubeUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-2 min-h-11 px-5 py-2.5 rounded-lg bg-red-700 hover:bg-red-800 text-white font-medium border border-transparent transition-colors"
    >
      Watch on YouTube
      <span className="sr-only"> (opens in a new tab)</span>
      <span aria-hidden="true">↗</span>
    </a>
  );
}

/**
 * Semantic recipe detail article displaying progressive back navigation, an
 * eager, high-priority hero image (or accessible fallback), metadata badges, structured
 * ingredients, step-by-step instructions, and an optional privacy-enhanced
 * YouTube video preview with progressive fallback links.
 */
export default function MealDetail({ meal, returnPath }: MealDetailProps) {
  const hasPrimaryMetadata = meal.category !== null || meal.area !== null;
  const backLabel =
    returnPath === "/" ? "Back to search" : "Back to search results";
  const youtubeEmbedUrl = getYoutubeEmbedUrl(meal.youtubeUrl);

  return (
    <article className="max-w-4xl mx-auto space-y-6">
      <nav aria-label="Back navigation">
        <Link
          href={returnPath}
          className="inline-flex items-center gap-2 min-h-11 px-3 py-2 -ml-3 rounded-lg text-sm font-medium text-blue-700 hover:text-blue-800 hover:bg-blue-50 transition-colors"
        >
          <span aria-hidden="true">←</span>
          {backLabel}
        </Link>
      </nav>

      {/* Side-by-side 1:1 header sized to TheMealDB's 700×700 image ceiling (ADR-006). */}
      <header className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden grid grid-cols-1 sm:grid-cols-[18rem_minmax(0,1fr)] md:grid-cols-[22rem_minmax(0,1fr)]">
        {meal.thumbnail !== null ? (
          <div className="relative aspect-square w-full max-h-96 sm:max-h-none sm:aspect-auto sm:min-h-[18rem] md:min-h-[22rem] bg-gray-100">
            <Image
              src={meal.thumbnail}
              alt={meal.name}
              fill
              loading="eager"
              fetchPriority="high"
              sizes="(max-width: 639px) 100vw, (max-width: 767px) 288px, 352px"
              className="object-cover"
            />
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="aspect-square w-full max-h-96 sm:max-h-none sm:aspect-auto sm:min-h-[18rem] md:min-h-[22rem] bg-gray-100 text-gray-600 flex items-center justify-center px-4 text-center text-sm font-medium"
          >
            No image available
          </div>
        )}

        <div className="p-6 sm:p-8 flex flex-col justify-center">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-gray-900 break-words">
            {meal.name}
          </h1>

          {hasPrimaryMetadata ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {meal.category !== null ? (
                <span className="bg-blue-100 text-blue-900 border border-transparent px-3 py-1 rounded text-sm font-medium">
                  <span className="sr-only">Category: </span>
                  {meal.category}
                </span>
              ) : null}
              {meal.area !== null ? (
                <span className="bg-green-100 text-green-900 border border-transparent px-3 py-1 rounded text-sm font-medium">
                  <span className="sr-only">Cuisine: </span>
                  {meal.area}
                </span>
              ) : null}
            </div>
          ) : null}

          {meal.tags.length > 0 ? (
            <ul
              aria-label="Recipe tags"
              className="mt-4 flex flex-wrap gap-2"
            >
              {meal.tags.map((tag) => (
                <li
                  key={tag}
                  className="bg-gray-100 text-gray-800 border border-transparent px-2.5 py-0.5 rounded-full text-xs sm:text-sm font-medium"
                >
                  {tag}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </header>

      <section
        aria-labelledby="ingredients-heading"
        className="bg-white rounded-lg border border-gray-200 shadow-sm p-6"
      >
        <h2
          id="ingredients-heading"
          className="text-xl font-semibold text-gray-900 mb-4"
        >
          Ingredients
        </h2>
        {meal.ingredients.length > 0 ? (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5">
            {meal.ingredients.map((item, index) => (
              <li
                key={`${item.ingredient}-${index}`}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-gray-100 pb-2 text-sm sm:text-base"
              >
                <span className="font-medium text-gray-900">
                  {item.ingredient}
                </span>
                {item.measure.length > 0 ? (
                  <span className="text-gray-700">{item.measure}</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-gray-600">
            No ingredients listed for this recipe.
          </p>
        )}
      </section>

      <section
        aria-labelledby="instructions-heading"
        className="bg-white rounded-lg border border-gray-200 shadow-sm p-6"
      >
        <h2
          id="instructions-heading"
          className="text-xl font-semibold text-gray-900 mb-4"
        >
          Instructions
        </h2>
        {/* Render an ordered list only for multi-step instructions; keep single-block copy as a paragraph. */}
        {meal.instructions.length > 1 ? (
          <ol className="space-y-4 list-decimal list-outside pl-5 text-gray-800 leading-relaxed">
            {meal.instructions.map((step, index) => (
              <li key={`${index}-${step.slice(0, 24)}`}>{step}</li>
            ))}
          </ol>
        ) : meal.instructions.length === 1 ? (
          <p className="text-gray-800 leading-relaxed">
            {meal.instructions[0]}
          </p>
        ) : (
          <p className="text-gray-600">
            No cooking instructions available for this recipe.
          </p>
        )}
      </section>

      {meal.youtubeUrl !== null ? (
        <section
          aria-labelledby="video-heading"
          className="bg-white rounded-lg border border-gray-200 shadow-sm p-6"
        >
          <h2
            id="video-heading"
            className="text-xl font-semibold text-gray-900 mb-4"
          >
            Video Tutorial
          </h2>
          {youtubeEmbedUrl !== null ? (
            <>
              <div className="aspect-video w-full overflow-hidden rounded-lg bg-gray-100">
                <iframe
                  src={youtubeEmbedUrl}
                  title={`${meal.name} video tutorial`}
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              </div>
              {/* Provide a native link when JS is disabled because YouTube embeds require client scripts. */}
              <noscript>
                <div className="mt-4">
                  <YoutubeFallbackLink youtubeUrl={meal.youtubeUrl} />
                </div>
              </noscript>
            </>
          ) : (
            <YoutubeFallbackLink youtubeUrl={meal.youtubeUrl} />
          )}
        </section>
      ) : null}
    </article>
  );
}
