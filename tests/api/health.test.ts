/** @jest-environment node */
import type { NextApiRequest, NextApiResponse } from "next";
import handler, { type HealthApiResponse } from "@/pages/api/health";

function createMockContext(method = "GET") {
  const headers: Record<string, string | string[]> = {};
  let statusCode = 200;
  let body: HealthApiResponse | undefined;

  const req = { method } as NextApiRequest;
  const res = {
    setHeader(name: string, value: string | string[]) {
      headers[name] = value;
      return res;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: HealthApiResponse) {
      body = payload;
      return res;
    },
  } as unknown as NextApiResponse<HealthApiResponse>;

  return {
    req,
    res,
    getHeaders: () => headers,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

describe("/api/health", () => {
  it("returns 200 with ok status, ISO timestamp, and no-store cache header for GET", () => {
    const ctx = createMockContext("GET");

    handler(ctx.req, ctx.res);

    expect(ctx.getStatus()).toBe(200);
    expect(ctx.getHeaders()["Cache-Control"]).toBe("no-store");

    const body = ctx.getBody();
    expect(body).toBeDefined();
    expect(body).toMatchObject({ status: "ok" });

    if (body && "timestamp" in body) {
      expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    } else {
      throw new Error("Expected a HealthResponse payload with timestamp");
    }
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])(
    "returns 405 with Allow: GET header for %s requests",
    (method) => {
      const ctx = createMockContext(method);

      handler(ctx.req, ctx.res);

      expect(ctx.getStatus()).toBe(405);
      expect(ctx.getHeaders()["Allow"]).toBe("GET");
      expect(ctx.getBody()).toEqual({ error: "Method Not Allowed" });
    },
  );
});
