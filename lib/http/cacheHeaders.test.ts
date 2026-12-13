/** @jest-environment node */

import type { ServerResponse } from "node:http";
import {
  NETLIFY_VARY_HEADER,
  setNoStoreHeaders,
  setPublicCacheHeaders,
} from "./cacheHeaders";

function createMockResponse() {
  const headers: Record<string, string> = {};
  const res = {
    setHeader(name: string, value: string | number | readonly string[]) {
      headers[name] = Array.isArray(value) ? value.join(", ") : String(value);
      return res;
    },
  } as unknown as ServerResponse;

  return { res, headers };
}

describe("HTTP cache header helpers", () => {
  it("sets 1-hour public and Netlify CDN cache headers for the default tier", () => {
    const { res, headers } = createMockResponse();

    setPublicCacheHeaders(res, "default");

    expect(headers).toEqual({
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      "Netlify-CDN-Cache-Control":
        "public, durable, s-maxage=3600, stale-while-revalidate=86400",
      "Netlify-Vary": NETLIFY_VARY_HEADER,
    });
  });

  it("sets 60-second public and Netlify CDN cache headers for the active tier", () => {
    const { res, headers } = createMockResponse();

    setPublicCacheHeaders(res, "active");

    expect(headers).toEqual({
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      "Netlify-CDN-Cache-Control":
        "public, durable, s-maxage=60, stale-while-revalidate=300",
      "Netlify-Vary": NETLIFY_VARY_HEADER,
    });
  });

  it("sets Cache-Control: no-store without CDN headers via setNoStoreHeaders", () => {
    const { res, headers } = createMockResponse();

    setNoStoreHeaders(res);

    expect(headers).toEqual({
      "Cache-Control": "no-store",
    });
  });
});
