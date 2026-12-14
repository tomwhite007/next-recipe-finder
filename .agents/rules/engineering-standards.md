---
trigger: always_on
description: Enforce Recipe Finder engineering standards covering Next.js Pages Router architecture, progressive enhancement without JavaScript, WCAG 2.2 AA accessibility, SSR/validation/security hygiene, ADR-003 test placement, and Next.js 16 verification gates.
---

# Engineering Standards Rule

Follow these standards across all pages, components, domain modules, API routes, tests, and documentation in this repository. Pair this rule with `typescript-conventions.md` and `uk-english.md`.

## 1. Architecture & Next.js Pages Router

- **Pages Router only:** Use `pages/`, `_app.tsx`, `_document.tsx`, `getServerSideProps`, and `pages/api/*`. Never introduce App Router (`app/`), React Server Components, `'use server'` actions, or `getInitialProps` in `_app.tsx`.
- **Functional Core separation:** Keep pure, framework-free domain logic, schemas, and URL helpers under `lib/domain/`, `lib/schemas/`, and `lib/utils.ts`. Keep server caching and upstream HTTP I/O under `lib/cache/` and `lib/services/`.
- **Next.js config hygiene:** Preserve `agentRules: false`, Turbopack compatibility (avoid custom Webpack hooks), and strict `images.remotePatterns` (`https`, `www.themealdb.com`, `/images/**`) in `next.config.ts`.
- **Light-only styling (ADR-001):** Standardise on a single consistent light palette (`color-scheme: light` in `styles/globals.css`, no stray `dark:` classes) and CSS-first Tailwind v4 tokens (`@theme`) with no legacy `tailwind.config.js`.

## 2. Progressive Enhancement & Forms (ADR-002)

- **Zero-JS core flows:** Search, multi-select filtering, pagination, recipe detail navigation, back links, and `"Clear All"` must all work with JavaScript disabled via standard HTML `<form method="GET">`, `<Link>`/`<a>`, URL query parameters, and `getServerSideProps`.
- **Unified GET form:** Never silently discard state from another control on submit. Use `<form id="recipe-search-form" method="GET" action="/">` in `SearchBar`, keep results outside `<form>`, and place `form={formId}` directly on **every** `<input type="checkbox">` and `<button type="submit">` in `FilterPanel` (`<fieldset form>` alone does not associate external descendant controls under the HTML Living Standard).
- **No-JS submit visibility:** Wrap the `"Apply Filters"` `<button type="submit">` in `<noscript>` rather than hiding it with `useState`/`useEffect` so there is no hydration flash or layout shift.
- **Responsive `<details>` disclosure:** Drive the filter panel `<details open={isLg}>` with `useIsLg()` defaulting to `true` in SSR HTML, `<summary className="lg:hidden">`, and a static `hidden lg:flex` desktop heading (collapsing on mobile JS mount `< 1024px`). Desktop renders open immediately without JS, while mobile no-JS keeps filters visible and natively collapsible via `<summary>`.
- **Predictable JS enhancement:** On checkbox auto-submit, navigate with `router.push(url, undefined, { scroll: false })` to preserve scroll position and announce result updates via a permanently mounted `role="status"` live region.

## 3. WCAG 2.2 AA Accessibility & Semantic HTML

- **Landmarks & semantics first:** Provide a skip-to-main-content link, `<header>`, `<main id="main-content" tabIndex={-1}>`, `<footer>`, `<search>`, `<aside aria-label="...">`, `<section aria-label="...">`, `<fieldset>`/`<legend>`, `<details>`/`<summary>`, `<ul>`/`<li>` around card grids and pagination links, `<ol>` for multi-step recipe instructions (`<p>` for a single paragraph), and `<input type="search">`.
- **Headings, focus & reflow:** Maintain one `<h1>` per page with no skipped heading levels, `:focus-visible` `outline` (never `box-shadow`-only), `scroll-padding-top` (*Focus Not Obscured*), `>= 24×24px` tap targets, `320px` / 400% zoom reflow (`flex-wrap`, no horizontal clipping), `border border-transparent` on badges/pills (`forced-colors` hygiene), and `prefers-reduced-motion` support (never rely on `transitionend` without a timeout fallback).
- **Voice control & loading states:** Keep accessible names aligned with visible labels (avoid mismatched `aria-label` text) and set `aria-busy` on loading result regions after a ~150ms delay threshold.

## 4. SSR, Data Serialisation & Performance

- **Minimal DTOs:** Pass lean UI DTOs (`MealCardDto`, `MealDetailDto`) from `getServerSideProps`—never serialise raw upstream API records into `__NEXT_DATA__`.
- **JSON serialisation safety:** Emit `null` (never `undefined`) for absent optional DTO fields.
- **Parallel I/O without N+1:** Run independent upstream fetches via `Promise.all` / `Promise.allSettled`; never issue N+1 `lookup.php` detail calls on list pages.
- **Image LCP hygiene:** Use `loading="eager"` and `fetchPriority="high"` (not deprecated `priority`, and omitting `preload` on Pages Router with React 19 to avoid duplicate SSR `<link rel="preload">` tags and late `next/head` client-navigation preload warnings) for detail hero images, and avoid `loading="lazy"` on above-the-fold first-row meal cards.

## 5. Validation, Security & Resilience

- **Boundary validation:** Validate untrusted URL query params, route IDs (`/^\d{1,20}$/`), API bodies, and server environment variables with Zod `safeParse`—never throw unhandled errors on malformed inputs.
- **Query bounds & allowlisting:** Enforce `MAX_SEARCH_LENGTH = 200` (mirrored via `maxLength` on `SearchBar`), `MAX_FILTER_VALUES = 50`, and `MAX_FILTER_VALUE_LENGTH = 100`. Canonicalise filter params case-insensitively against cached category/area allowlists before upstream filter requests: drop unrecognised values from mixed OR groups, short-circuit zero-match requested groups to `[]` without upstream HTTP calls, and never falsely reject valid filters if the metadata fetch itself fails.
- **Payload & URL guards:** Guard external arrays (`Array.isArray(data.meals)` so `{ meals: "Invalid ID" }` yields a clean not-found/404 UI rather than `500`), canonicalise return paths (`getSafeReturnPath` blocking `//`, `/\`, and non-root open redirects), and allowlist external URLs (`https:` + strict hostnames for YouTube and thumbnails). Never use raw `dangerouslySetInnerHTML` or commit `.env.local`, secrets, or PII.
- **Timeouts & runtime parity:** Guard every upstream `fetch` with `AbortSignal.timeout(ms)` and return discriminated-union `Result<T>` values separating empty results from upstream failures. Avoid Node >22-only APIs so code remains compatible with Node 22 LTS.

## 6. API Routes & Caching Hygiene

- **Explicit HTTP methods:** Guard `req.method` in API handlers (`405` + `Allow` header). Keep `/api/health` returning `Cache-Control: no-store`.
- **Response caching:** Set `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` (and optional `Netlify-CDN-Cache-Control: public, durable, s-maxage=60, stale-while-revalidate=300` when targeting Netlify) on healthy public SSR responses; never cache upstream errors.
- **In-memory cache discipline:** Keep the server cache bounded (LRU `maxEntries`), tiered by TTL, coalesced against stampedes (singleflight), and concise/readable.

## 7. Testing Standards & Placement (ADR-003)

- **Never place `*.test.*` or `*.spec.*` inside `pages/`:** Next.js treats files in `pages/` as routes. Place route and API tests in `tests/pages/` and `tests/api/`, co-locate component and `lib/` tests beside their source files, and keep Playwright E2E specs in `e2e/`.
- **Node environment for server/domain tests:** Use `/** @jest-environment node */` for domain, cache, service, API handler, and `getServerSideProps` tests.
- **RTL & mocking discipline:** Query rendered UI via `getByRole` and `getByLabelText`. Keep pure domain tests mock-free and mock HTTP only at the service boundary via injectable `fetch`.
- **E2E & accessibility verification:** Test Playwright happy paths, `javaScriptEnabled: false` (desktop filters open by default, cross-element submission from both `"Search"` and `<noscript>` `"Apply Filters"`, `320px` reflow + native `<summary>` toggle), and `@axe-core/playwright` (WCAG 2.2 AA) in **both** JS-enabled and JS-disabled modes.

## 8. Repository Hygiene & Verification Gates

- **Package & git discipline:** Honour `.npmrc` (`save-exact=true`), verify peer-dependency compatibility before installing packages, and use Conventional Commits (`type(scope): description`).
- **Explicit Next.js 16 checks:** Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` explicitly before every commit (`next build` no longer runs ESLint).
- **Self-contained repository:** Keep submitted code, comments, ADRs, and `README.md` self-contained without referencing external reference repositories or internal tooling trivia.
