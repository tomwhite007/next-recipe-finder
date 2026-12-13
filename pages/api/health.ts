import type { NextApiRequest, NextApiResponse } from "next";
import { setNoStoreHeaders } from "@/lib/http/cacheHeaders";

interface HealthResponse {
  status: "ok";
  timestamp: string;
}

interface ErrorResponse {
  error: string;
}

export type HealthApiResponse = HealthResponse | ErrorResponse;

/**
 * Lightweight health-check endpoint for readiness and liveness probes.
 * Accepts GET only and disables response caching.
 */
export default function handler(
  req: NextApiRequest,
  res: NextApiResponse<HealthApiResponse>,
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  setNoStoreHeaders(res);
  return res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
}
