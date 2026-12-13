export const DEFAULT_MEALDB_API_BASE_URL =
  "https://www.themealdb.com/api/json/v1/1";
export const DEFAULT_FETCH_TIMEOUT_MS = 8_000;

export type UpstreamErrorCode =
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "UPSTREAM_ERROR"
  | "INVALID_RESPONSE"
  | "CONFIG_ERROR";

export type MealLookupErrorCode =
  | UpstreamErrorCode
  | "INVALID_ID"
  | "NOT_FOUND";

export interface ServiceError<TCode extends string = UpstreamErrorCode> {
  code: TCode;
  message: string;
  status?: number;
}

export type ServiceResult<T, TCode extends string = UpstreamErrorCode> =
  | { ok: true; data: T }
  | { ok: false; error: ServiceError<TCode> };

export interface FetchMealDbOptions {
  baseUrl?: string;
  timeoutMs: number;
  fetchFn: typeof fetch;
}

/**
 * Private sentinel error thrown inside `ServerCache.getOrSet` fetchers so
 * upstream, configuration, and payload failures are never cached.
 */
export class MealDbRequestError extends Error {
  readonly serviceError: ServiceError<UpstreamErrorCode>;

  constructor(serviceError: ServiceError<UpstreamErrorCode>) {
    super(serviceError.message);
    this.name = "MealDbRequestError";
    this.serviceError = serviceError;
  }
}

export function assertValidTimeoutMs(timeoutMs: number): void {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError("timeoutMs must be a finite positive number");
  }
}

function isTimeoutOrAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

export function resolveBaseUrl(override?: string): ServiceResult<string> {
  const trimmed = (override ?? process.env.MEALDB_API_BASE_URL ?? "").trim();
  if (trimmed.length === 0) {
    return { ok: true, data: DEFAULT_MEALDB_API_BASE_URL };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: {
        code: "CONFIG_ERROR",
        message: "MEALDB_API_BASE_URL must be a valid HTTP or HTTPS URL.",
      },
    };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return {
      ok: false,
      error: {
        code: "CONFIG_ERROR",
        message: "MEALDB_API_BASE_URL must use http or https protocol.",
      },
    };
  }

  if (parsed.username !== "" || parsed.password !== "") {
    return {
      ok: false,
      error: {
        code: "CONFIG_ERROR",
        message: "MEALDB_API_BASE_URL must not contain credentials.",
      },
    };
  }

  if (parsed.search !== "" || parsed.hash !== "") {
    return {
      ok: false,
      error: {
        code: "CONFIG_ERROR",
        message:
          "MEALDB_API_BASE_URL must not contain query parameters or fragments.",
      },
    };
  }

  return { ok: true, data: parsed.toString().replace(/\/+$/, "") };
}

/**
 * Logs upstream failures with static endpoint labels and status codes only,
 * never raw search terms, meal IDs, URLs, or secrets.
 */
function logUpstreamError(
  endpoint: string,
  error: ServiceError<UpstreamErrorCode>,
): void {
  const metadata: {
    service: string;
    code: UpstreamErrorCode;
    endpoint: string;
    status?: number;
  } = {
    service: "mealdb",
    code: error.code,
    endpoint,
  };

  if (error.status !== undefined) {
    metadata.status = error.status;
  }

  if (error.code === "TIMEOUT" || error.code === "UPSTREAM_ERROR") {
    console.warn("[mealdb] Upstream request failed", metadata);
    return;
  }

  console.error("[mealdb] Upstream request failed", metadata);
}

export async function fetchMealDbJson(
  endpointPath: string,
  options: FetchMealDbOptions,
): Promise<unknown> {
  const baseUrlResult = resolveBaseUrl(options.baseUrl);
  if (!baseUrlResult.ok) {
    throw new MealDbRequestError(baseUrlResult.error);
  }

  const requestUrl = `${baseUrlResult.data}/${endpointPath}`;
  let response: Response;

  try {
    response = await options.fetchFn(requestUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(options.timeoutMs),
    });
  } catch (error: unknown) {
    if (isTimeoutOrAbortError(error)) {
      throw new MealDbRequestError({
        code: "TIMEOUT",
        message: "TheMealDB request timed out.",
      });
    }

    throw new MealDbRequestError({
      code: "NETWORK_ERROR",
      message: "Failed to reach TheMealDB upstream service.",
    });
  }

  if (!response.ok) {
    throw new MealDbRequestError({
      code: "UPSTREAM_ERROR",
      message: `TheMealDB returned HTTP ${response.status}.`,
      status: response.status,
    });
  }

  try {
    return await response.json();
  } catch (error: unknown) {
    if (isTimeoutOrAbortError(error)) {
      throw new MealDbRequestError({
        code: "TIMEOUT",
        message: "TheMealDB response body timed out.",
      });
    }

    throw new MealDbRequestError({
      code: "INVALID_RESPONSE",
      message: "TheMealDB returned invalid JSON.",
    });
  }
}

export async function toServiceResult<T>(
  endpoint: string,
  operation: () => Promise<T>,
): Promise<ServiceResult<T>> {
  try {
    const data = await operation();
    return { ok: true, data };
  } catch (error: unknown) {
    const serviceError: ServiceError<UpstreamErrorCode> =
      error instanceof MealDbRequestError
        ? error.serviceError
        : {
            code: "INVALID_RESPONSE",
            message: "Unexpected failure while processing TheMealDB response.",
          };

    logUpstreamError(endpoint, serviceError);
    return { ok: false, error: serviceError };
  }
}
