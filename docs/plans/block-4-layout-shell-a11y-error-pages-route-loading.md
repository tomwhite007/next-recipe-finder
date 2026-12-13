# Block 4: Layout Shell, A11y Foundation, Error Pages & Route Loading State

**Source Plan:** `docs/Assessment-Plan.md` (Block 4)  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-001](../DECISIONS.md#adr-001-standardise-on-a-light-only-palette), [ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes))  
**Requirements Covered:** `REQUIREMENTS.md` 3.3, 5.7, 7.1, General Must Haves (TypeScript, progressive enhancement, clean structure), Bonus Points (WCAG 2.2 AA accessibility, semantic HTML, graceful JS enhancements)  
**Suggested Commit:** `feat(layout): add accessible app shell, error pages, and route loading indicator`

---

## Goal

Establish a shared, WCAG 2.2 AA-compliant application shell (`Layout`) mounted via `pages/_app.tsx` with a skip-to-main-content link, semantic page landmarks (`<header>`, `<main id="main-content" tabIndex={-1}>`, `<footer>`), consistent light-only theme contrast (ADR-001), delayed `next/router` route-transition loading feedback (`~150ms` threshold, `aria-busy`, permanently mounted `role="status"` live region, `prefers-reduced-motion` support), and clean, stack-trace-free `404` and `_error` routes.

---

## Already Completed in Block 0

- **`styles/globals.css` baseline:** Already configures `color-scheme: light`, `scroll-padding-top: 5rem`, `:focus-visible` `outline`, `@media (prefers-reduced-motion: reduce)`, and additive `@theme` light tokens (`--color-surface`, `--color-surface-subtle`, `--color-ink`, `--color-ink-muted`, `--color-focus-ring`).
- **Light-only contrast alignment:** Stray `dark:*` classes in `pages/index.tsx` were already removed in Block 0 (verify zero `dark:` classes remain across `pages/`, `components/`, and `styles/`).

---

## Scope & Non-Goals

- **In scope:**
  - Auditing/refining `pages/_document.tsx` (strictly server-only, `<Html lang="en">`, zero hooks or client state).
  - Creating `hooks/useRouteLoading.ts` + co-located `hooks/useRouteLoading.test.ts`, and adding `'hooks/**/*.{js,jsx,ts,tsx}'` to `collectCoverageFrom` in `jest.config.js`.
  - Creating `components/layout/RouteLoadingContext.tsx` (providing `RouteLoadingContext` and `useIsRouteLoading`) so `Layout` and Block 6's results `<section>` share the same delayed boolean without duplicate `router.events` subscriptions.
  - Creating `components/ui/LoadingIndicator.tsx` + co-located `components/ui/LoadingIndicator.test.tsx`.
  - Creating `components/ui/ErrorView.tsx` (reusable light-only error card primitive shared by `pages/404.tsx` and `pages/_error.tsx`) + co-located `components/ui/ErrorView.test.tsx`.
  - Creating `components/layout/Layout.tsx` + co-located `components/layout/Layout.test.tsx`.
  - Updating `pages/_app.tsx` (wrapping `<Component {...pageProps} />` in `<Layout>` plus default `<Head>` metadata, with strictly **no** `getInitialProps`) and aligning `pages/index.tsx` to render inside the shared shell without duplicate outer wrappers or nested `<header>` landmarks.
  - Creating `pages/404.tsx` and `pages/_error.tsx` plus route tests in `tests/pages/404.test.tsx`, `tests/pages/_error.test.tsx`, and `tests/pages/_app.test.tsx` (per ADR-003—never placing `*.test.*` inside `pages/`).
  - Updating `styles/globals.css` only if a lightweight indeterminate progress-bar `@keyframes` animation is added (automatically neutralised by `@media (prefers-reduced-motion: reduce)`).
  - Zero new npm dependencies are required.
- **Out of scope:**
  - Modifying `SearchBar`, `FilterPanel`, or `ActiveFilters` (Block 5).
  - Wiring `pages/index.tsx` `getServerSideProps`, `MealCard`, `Pagination`, `EmptyState`, or inline upstream API error banners (Block 6).
  - Implementing `/meals/[id]` (Block 7).
  - Playwright E2E or `@axe-core/playwright` automation (Block 8).

---

## Ordered Implementation Steps

### 1. Audit `pages/_document.tsx` and add optional loading-bar keyframes in `styles/globals.css`
- Keep `pages/_document.tsx` strictly server-only (`<Html lang="en">`, `<Head />`, `<body className="min-h-screen antialiased">`, `<Main />`, `<NextScript />`)—no React hooks, state, event handlers, `<title>`, or `<meta name="viewport">`.
- Confirm zero `dark:` classes exist across `pages/`, `components/`, and `styles/`.
- In `styles/globals.css`, optionally add a lightweight `@keyframes route-progress-slide` utility animation for the top loading indicator bar (automatically neutralised by the existing `@media (prefers-reduced-motion: reduce)` rule, and never relying on `transitionend`).

### 2. Implement `hooks/useRouteLoading.ts` and `components/layout/RouteLoadingContext.tsx`
- Export `ROUTE_LOADING_DELAY_MS = 150` from `hooks/useRouteLoading.ts`.
- Define `interface UseRouteLoadingOptions` (honouring `typescript-conventions.md` and `@typescript-eslint/consistent-type-definitions`):
  ```ts
  export interface UseRouteLoadingOptions {
    delayMs?: number;
  }
  ```
- Implement `useRouteLoading(options?: UseRouteLoadingOptions): boolean`:
  - Uses `useRouter()` from `next/router` and subscribes to `routeChangeStart`, `routeChangeComplete`, and `routeChangeError`.
  - On `routeChangeStart`: clears any existing timer and schedules a `setTimeout` for `delayMs` (default `150ms`) before calling `setIsLoading(true)`, preventing visual flicker on fast or cached transitions.
  - On `routeChangeComplete` and `routeChangeError`: clears any pending timer and sets `isLoading` to `false`.
  - Cleans up all three router listeners and any pending timer on unmount.
- Create `components/layout/RouteLoadingContext.tsx` exporting `RouteLoadingContext` and `useIsRouteLoading(): boolean` (defaulting to `false`) so `Layout` provides the single delayed boolean to the component tree and Block 6's results `<section>` can bind `aria-busy={isRouteLoading || undefined}` without registering duplicate router listeners.
- Add `'hooks/**/*.{js,jsx,ts,tsx}'` to `collectCoverageFrom` in `jest.config.js`.

### 3. Build `components/ui/LoadingIndicator.tsx`
- Define `interface LoadingIndicatorProps`:
  ```ts
  export interface LoadingIndicatorProps {
    isLoading: boolean;
    label?: string;
  }
  ```
  (with `label` defaulting to `"Loading page..."`).
- **Permanently mounted `role="status"` live region:** Always render `<div role="status" aria-live="polite" aria-atomic="true" className="sr-only">{isLoading ? label : ""}</div>` in the DOM—never conditionally mount or unmount the container, because VoiceOver and NVDA frequently miss announcements on freshly mounted live regions.
- **Zero-CLS visual indicator:** When `isLoading` is `true`, render a fixed top progress bar (`fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-blue-100 pointer-events-none`, `aria-hidden="true"`) containing an inner indicator (`bg-blue-600 forced-colors:bg-[Highlight]`) that degrades to a full-width solid bar under `prefers-reduced-motion: reduce` (`motion-reduce:animate-none motion-reduce:w-full`).
- **No-JS behaviour:** With JavaScript disabled, `isLoading` stays `false`, no decorative bar renders, and the browser's native navigation indicator handles full-page `GET` loads.

### 4. Build `components/layout/Layout.tsx`
- Define `interface LayoutProps`:
  ```ts
  export interface LayoutProps {
    children: React.ReactNode;
    isLoadingOverride?: boolean;
  }
  ```
  (consuming `useRouteLoading()` when `isLoadingOverride` is omitted so unit tests can also control loading state deterministically).
- Provide an outer flex column (`min-h-screen flex flex-col bg-surface-subtle text-ink`) containing:
  1. **Skip-to-main-content link** as the first focusable element:
     ```tsx
     <a
       href="#main-content"
       className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-blue-700 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg border border-transparent"
     >
       Skip to main content
     </a>
     ```
     (works without JavaScript, provides a `>= 24×24px` tap target, meets >4.5:1 contrast, and keeps `border border-transparent` for `forced-colors` hygiene).
  2. **`<LoadingIndicator isLoading={isLoading} />`**.
  3. **`<header>` banner landmark:** Compact single-row light bar (`bg-white border-b border-gray-200`) containing a brand `<Link href="/">Recipe Finder</Link>` (`inline-flex items-center min-h-11 text-xl font-bold text-gray-900 hover:text-blue-700`—explicitly **not** an `<h1>`, so every page owns its single `<h1>` inside `<main>`). Use `flex-wrap` so `320px` and 400% zoom reflow cleanly without horizontal clipping. Keep `<header>` static rather than sticky on small viewports to preserve vertical space at 400% zoom whilst retaining `scroll-padding-top: 5rem` for focus-not-obscured headroom.
  4. **`<main id="main-content" tabIndex={-1} aria-busy={isLoading ? "true" : undefined} className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">`:** Wraps `{children}` inside `RouteLoadingContext.Provider`.
  5. **`<footer>` contentinfo landmark:** Compact light footer (`bg-white border-t border-gray-200 mt-auto`) with accessible muted copy (`text-sm text-gray-600`, >7:1 contrast on white) crediting recipe data to TheMealDB (`https://www.themealdb.com/`, `rel="noopener noreferrer"`).

### 5. Wire `pages/_app.tsx` and align `pages/index.tsx` to the shared shell
- In `pages/_app.tsx`:
  - Keep `import "@/styles/globals.css";` and **never** add `getInitialProps` (preserving Automatic Static Optimization app-wide).
  - Render default `<Head>` metadata (`<title>Recipe Finder</title>`, `<meta name="description" content="Search and discover delicious meals from around the world." />`, `<meta name="viewport" content="width=device-width, initial-scale=1" />`) so individual pages can override `<title>` via their own `<Head>`.
  - Wrap `<Component {...pageProps} />` inside `<Layout>`.
- In `pages/index.tsx`:
  - Remove the now-redundant outer `<div className="min-h-screen bg-gray-50"><div className="max-w-7xl ...">` wrapper and replace the inner `<header className="mb-8">` with `<div className="mb-8">` so the document has exactly one `<header>` banner landmark (in `Layout`) and one `<h1>Recipe Finder</h1>` inside `<main>`. Keep the Block 5/6 placeholder slots intact for now.

### 6. Create `components/ui/ErrorView.tsx`, `pages/404.tsx`, and `pages/_error.tsx`
- **`components/ui/ErrorView.tsx`:**
  - Define `interface ErrorViewProps`:
    ```ts
    export interface ErrorViewProps {
      statusCode?: number;
      title: string;
      message: string;
    }
    ```
  - Render a centred light-only error card (`max-w-lg mx-auto my-8 rounded-lg border border-red-200 bg-red-50/70 p-8 text-center`) with an optional status badge (`border border-transparent` + `bg-red-100 text-red-800` for WCAG AA contrast and `forced-colors` hygiene), a single `<h1>` (`title`), friendly UK English description (`message`), and a primary `<Link href="/">Back to Home</Link>` CTA (`inline-flex items-center justify-center min-h-11 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium border border-transparent transition-colors`).
  - Avoid client-only `"Try Again"` `onClick` buttons that do nothing with JavaScript disabled; keep `<Link href="/">Back to Home</Link>` as the primary recovery path so recovery works identically with and without JavaScript.
- **`pages/404.tsx`:**
  - Statically generated page (no `getInitialProps` or `getServerSideProps`).
  - Sets `<Head><title>Page Not Found | Recipe Finder</title></Head>`.
  - Renders `<ErrorView statusCode={404} title="Page Not Found" message="Sorry, we couldn't find the page you were looking for. It may have been moved or removed." />`.
- **`pages/_error.tsx`:**
  - Implements `NextPage<ErrorPageProps>` with `interface ErrorPageProps { statusCode: number; }`.
  - Uses `ErrorPage.getInitialProps = ({ res, err }: NextPageContext): ErrorPageProps => ({ statusCode: res?.statusCode ?? err?.statusCode ?? 500 })` (Next.js Pages Router requires `getInitialProps` specifically on `_error.tsx` and does not support `getServerSideProps` there; this does not affect Automatic Static Optimization on other pages).
  - Never exposes `err.message`, `err.stack`, or raw internal details in props or rendered JSX.
  - Sets `<Head><title>{statusCode === 404 ? "Page Not Found" : "Something Went Wrong"} | Recipe Finder</title></Head>` and renders `<ErrorView>` with tailored friendly UK English copy for `404` vs `5xx`/unexpected errors.

### 7. Write unit and route tests (following ADR-003)
- **Co-located tests:**
  - `hooks/useRouteLoading.test.ts`: Uses Jest fake timers and a mocked `next/router` event emitter to verify: loading stays `false` before `150ms`; transitions to `true` at `150ms`; resets to `false` on `routeChangeComplete` and `routeChangeError`; handles rapid back-to-back `routeChangeStart` calls; cleans up listeners and pending timers on unmount.
  - `components/ui/LoadingIndicator.test.tsx`: Verifies `role="status"` (`aria-live="polite"`, `aria-atomic="true"`) remains mounted in both idle (`""`) and loading (`"Loading page..."` / custom `label`) states, and the visual progress bar (`aria-hidden="true"`) only renders whilst `isLoading` is `true`.
  - `components/ui/ErrorView.test.tsx`: Verifies `<h1>`, optional status code badge (when provided vs omitted), message copy, and `<Link href="/">Back to Home</Link>` via `getByRole`.
  - `components/layout/Layout.test.tsx`: Verifies skip link (`href="#main-content"`), `<header>` (`banner`), `<main id="main-content" tabIndex={-1}>` (`main`), `<footer>` (`contentinfo`), brand link to `/` (not an `<h1>`), `aria-busy` toggling on `<main>`, and `useIsRouteLoading()` context propagation to descendants.
- **Top-level route tests under `tests/pages/` (never inside `pages/`):**
  - `tests/pages/404.test.tsx`: Verifies single `<h1>` (`"Page Not Found"`), friendly copy, `"Back to Home"` link (`href="/"`), and absence of stack traces.
  - `tests/pages/_error.test.tsx`: Verifies `getInitialProps` status-code resolution (`res.statusCode`, `err.statusCode`, default `500`), rendered copy for `404` and `500`, `"Back to Home"` link, and confirms `err.stack` and `err.message` are never leaked into props or DOM.
  - `tests/pages/_app.test.tsx`: Verifies `App` renders the page component inside the shared `Layout` landmarks and asserts `expect((App as { getInitialProps?: unknown }).getInitialProps).toBeUndefined()` (guarding Automatic Static Optimization).

---

## Pitfalls & Guardrails

1. **No `getInitialProps` in `pages/_app.tsx`:** Adding it disables Automatic Static Optimization across every page. Keep `getInitialProps` strictly limited to `pages/_error.tsx` (where Next.js Pages Router requires it).
2. **Never mount `<h1>` in `Layout`'s `<header>`:** Every page (`pages/index.tsx`, `pages/meals/[id].tsx`, `pages/404.tsx`, `pages/_error.tsx`) owns its sole `<h1>` inside `<main>`. Placing an `<h1>` in the header breaks heading hierarchy on detail and error pages.
3. **Avoid nested `<header>` landmarks in `pages/index.tsx`:** Replace the starter `<header>` inside `pages/index.tsx` with a `<div>` so the document has one clean banner landmark from `Layout`.
4. **Permanently mounted `role="status"` live region:** Never conditionally render `{isLoading && <div role="status">...</div>}`—keep the live region permanently mounted and update only its inner text so VoiceOver and NVDA announce transitions reliably.
5. **Never leak stack traces or raw `err.message` in `pages/_error.tsx`:** Pass only sanitised `statusCode` from `getInitialProps` and render static, friendly UK English copy.
6. **Avoid dead JS-only buttons on error pages:** Do not rely on `onClick={() => window.location.reload()}` as the primary recovery control without a no-JS equivalent; make `<Link href="/">Back to Home</Link>` the primary recovery link.
7. **Reduced motion and `transitionend`:** Never gate loading indicator teardown on `transitionend` events (they may not fire under `prefers-reduced-motion: reduce`); drive state strictly from `next/router` lifecycle events and timers.
8. **No test files inside `pages/` (ADR-003):** Place route tests in `tests/pages/404.test.tsx`, `tests/pages/_error.test.tsx`, and `tests/pages/_app.test.tsx`.
9. **No `<meta name="viewport">` or `<title>` in `pages/_document.tsx`:** Keep viewport and default document `<title>` in `pages/_app.tsx` via `next/head` so Next.js avoids build warnings and pages can override `<title>` cleanly.
10. **Strict TypeScript `interface` rule:** Use `interface` for all component prop and hook option objects to satisfy `@typescript-eslint/consistent-type-definitions` (`"error"`).

---

## Verification Checklist (Standing Gate)

Run all four checks explicitly (Next.js 16 `next build` no longer runs ESLint):
- [ ] `npm run lint` — 0 warnings/errors (including `@typescript-eslint/consistent-type-definitions` and Next.js document/head rules).
- [ ] `npm run typecheck` (`tsc --noEmit`) — 0 errors.
- [ ] `npm test` — all existing tests plus new `hooks/`, `components/`, and `tests/pages/` tests pass deterministically.
- [ ] `npm run build` — production build succeeds cleanly, `/404` is statically generated, `/` remains clean, and zero test files are registered as routes.
- [ ] `git status` — confirms only Block 4 files (and `jest.config.js` with `hooks/` added to `collectCoverageFrom`) are added/modified, with zero new dependencies.
