import type { ServerResponse } from "node:http";

/**
 * Cache durability tier for public SSR responses.
 */
export type PublicCacheTier = "default" | "active";

/**
 * Netlify edge/durable cache key variance covering all SSR query parameters
 * and Pages Router data-request signals while ignoring unrelated tracking params.
 */
export const NETLIFY_VARY_HEADER =
  "query=search|category|area|page|from|__nextDataReq, header=x-nextjs-data|accept-encoding";

const PUBLIC_CACHE_HEADERS: Record<
  PublicCacheTier,
  { cacheControl: string; netlifyCdn: string }
> = {
  // Low-cardinality landing page: 1h edge cache with 24h stale-while-revalidate.
  default: {
    cacheControl: "public, s-maxage=3600, stale-while-revalidate=86400",
    netlifyCdn:
      "public, durable, s-maxage=3600, stale-while-revalidate=86400",
  },
  // High-cardinality queries and meal details: 60s edge cache with 5m SWR.
  active: {
    cacheControl: "public, s-maxage=60, stale-while-revalidate=300",
    netlifyCdn: "public, durable, s-maxage=60, stale-while-revalidate=300",
  },
};

/**
 * Applies public `Cache-Control`, `Netlify-CDN-Cache-Control`, and `Netlify-Vary`
 * headers for healthy SSR page responses.
 */
export function setPublicCacheHeaders(
  res: ServerResponse,
  tier: PublicCacheTier,
): void {
  const headers = PUBLIC_CACHE_HEADERS[tier];
  res.setHeader("Cache-Control", headers.cacheControl);
  res.setHeader("Netlify-CDN-Cache-Control", headers.netlifyCdn);
  res.setHeader("Netlify-Vary", NETLIFY_VARY_HEADER);
}

/**
 * Disables HTTP caching on error, 404, and health-probe responses.
 */
export function setNoStoreHeaders(res: ServerResponse): void {
  res.setHeader("Cache-Control", "no-store");
}
