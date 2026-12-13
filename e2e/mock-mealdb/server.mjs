/**
 * Zero-dependency deterministic HTTP stub for TheMealDB API used by offline
 * Playwright end-to-end tests. Simulates migrated demonym resolution,
 * transient/permanent upstream failures, and delayed search responses.
 */
import http from "node:http";
import {
  AREAS,
  CATEGORIES,
  MEALS,
  MIGRATED_DEMONYMS,
  toMealSummary,
} from "./fixtures.mjs";

const HOST = "127.0.0.1";
const PORT = Number(process.env.MOCK_MEALDB_PORT ?? 4010);
const BASE_PATH = "/api/json/v1/1/";
const seenTransientQueries = new Set();
const seenTransientIds = new Set();

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

function handleRequest(req, res) {
  if (req.method !== "GET") {
    sendJson(
      res,
      405,
      { error: "Method Not Allowed" },
      { Allow: "GET" },
    );
    return;
  }

  const requestUrl = new URL(req.url ?? "/", `http://${HOST}:${PORT}`);
  if (!requestUrl.pathname.startsWith(BASE_PATH)) {
    sendJson(res, 404, { error: "Not Found" });
    return;
  }

  const endpoint = requestUrl.pathname.slice(BASE_PATH.length);

  if (endpoint === "list.php") {
    if (requestUrl.searchParams.get("c") === "list") {
      sendJson(res, 200, { meals: CATEGORIES });
      return;
    }
    if (requestUrl.searchParams.get("a") === "list") {
      sendJson(res, 200, { meals: AREAS });
      return;
    }
    sendJson(res, 200, { meals: null });
    return;
  }

  if (endpoint === "filter.php") {
    const categoryParam = requestUrl.searchParams.get("c");
    if (categoryParam !== null) {
      const target = categoryParam.trim().toLowerCase();
      if (target.length === 0) {
        sendJson(res, 200, { meals: null });
        return;
      }

      const matches = MEALS.filter(
        (meal) => (meal.strCategory ?? "").trim().toLowerCase() === target,
      ).map(toMealSummary);
      sendJson(res, 200, { meals: matches.length > 0 ? matches : null });
      return;
    }

    const areaParam = requestUrl.searchParams.get("a");
    if (areaParam !== null) {
      const target = areaParam.trim().toLowerCase();
      if (target.length === 0 || MIGRATED_DEMONYMS.has(target)) {
        sendJson(res, 200, { meals: null });
        return;
      }

      const matches = MEALS.filter((meal) => {
        const area = (meal.strArea ?? "").trim().toLowerCase();
        const country = (meal.strCountry ?? "").trim().toLowerCase();
        return area === target || country === target;
      }).map(toMealSummary);

      sendJson(res, 200, { meals: matches.length > 0 ? matches : null });
      return;
    }

    sendJson(res, 200, { meals: null });
    return;
  }

  if (endpoint === "search.php") {
    const query = (requestUrl.searchParams.get("s") ?? "").trim();
    if (query === "trigger-upstream-error") {
      sendJson(res, 500, { error: "Simulated upstream failure" });
      return;
    }

    if (query.startsWith("transient-error-")) {
      if (!seenTransientQueries.has(query)) {
        seenTransientQueries.add(query);
        sendJson(res, 500, { error: "Simulated transient upstream failure" });
        return;
      }

      sendJson(res, 200, { meals: [MEALS[0]] });
      return;
    }

    if (query.startsWith("slow-search-")) {
      setTimeout(() => {
        sendJson(res, 200, { meals: [MEALS[0]] });
      }, 650);
      return;
    }

    const needle = query.toLowerCase();
    const matches = MEALS.filter((meal) =>
      meal.strMeal.trim().toLowerCase().includes(needle),
    ).slice(0, 25);

    sendJson(res, 200, { meals: matches.length > 0 ? matches : null });
    return;
  }

  if (endpoint === "lookup.php") {
    const id = (requestUrl.searchParams.get("i") ?? "").trim();
    if (id === "9999999") {
      sendJson(res, 500, { error: "Simulated upstream failure" });
      return;
    }

    if (id.startsWith("9999") && /^\d+$/.test(id)) {
      if (!seenTransientIds.has(id)) {
        seenTransientIds.add(id);
        sendJson(res, 500, { error: "Simulated transient detail failure" });
        return;
      }

      const fallbackMeal =
        MEALS.find((meal) => meal.idMeal === "52772") ?? MEALS[0];
      sendJson(res, 200, { meals: [fallbackMeal] });
      return;
    }

    if (!/^\d+$/.test(id)) {
      sendJson(res, 200, { meals: "Invalid ID" });
      return;
    }

    const match = MEALS.find((meal) => meal.idMeal === id);
    sendJson(res, 200, { meals: match ? [match] : null });
    return;
  }

  sendJson(res, 404, { error: "Not Found" });
}

const server = http.createServer(handleRequest);

server.listen(PORT, HOST, () => {
  console.log(
    `Mock TheMealDB server listening on http://${HOST}:${PORT}${BASE_PATH}`,
  );
});

function shutdown() {
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
