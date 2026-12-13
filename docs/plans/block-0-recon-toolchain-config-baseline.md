# Block 0: Recon, Toolchain & Config Baseline

**Source Plan:** `docs/Assessment-Plan.md` (Block 0)  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-001](../DECISIONS.md#adr-001-standardise-on-a-light-only-palette), [ADR-002](../DECISIONS.md#adr-002-unified-get-form-via-html5-form-attribute), [ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes))  
**Suggested Commit:** `chore: configure next image domains, health route, and baseline scripts`

---

## Goal

Verify the live reference UX, resolve runtime and styling configuration blockers, establish the health-check API route and test layout, and confirm a clean green baseline (`lint`, `typecheck`, `test`, `build`).

---

## Already Completed

- **Live reference app findings & ADRs:** Documented in `docs/Assessment-Plan.md` and `docs/DECISIONS.md` (ADR-001 light-only palette, ADR-002 unified `GET` form, ADR-003 hybrid test placement).
- **Toolchain bootstrap:** Dependencies installed honouring `.npmrc` (`save-exact=true`) and baseline checks verified.
- **`zod` installation:** Deferred to **Block 1** so Block 0 introduces zero unused dependencies.

---

## Ordered Implementation Steps

### 1. Configure `next/image` remote patterns in `next.config.ts`
- Keep `reactStrictMode: true` and `agentRules: false` intact, with no custom Webpack hooks (Turbopack-compatible).
- Add `images.remotePatterns` tightly scoped to TheMealDB image assets:
  ```ts
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "www.themealdb.com",
        pathname: "/images/**",
      },
    ],
  },
  ```
- Leave Next.js 16 defaults for `minimumCacheTTL` (4 hours) and `qualities` (`[75]`) untouched.
- *(Note for Block 8: E2E stub fixtures should use local `/public` placeholder images rather than adding `localhost` or `dangerouslyAllowLocalIP` to production config.)*

### 2. Configure Tailwind v4 CSS-first tokens & inclusive baseline in `styles/globals.css` and align `pages/index.tsx`
- Keep `@import "tailwindcss";` in `styles/globals.css` (no legacy `tailwind.config.js`).
- Add a concise additive `@theme` block with semantic light-palette tokens (`--color-surface: #ffffff`, `--color-surface-subtle: #f9fafb`, `--color-ink: #111827`, `--color-ink-muted: #4b5563`, `--color-focus-ring: #2563eb`) without resetting Tailwind's default colour scale so all starter utility classes continue working unchanged.
- Add `@layer base` rules:
  - `html`: `color-scheme: light;` (per ADR-001, keeping native inputs, checkboxes, and scrollbars light regardless of OS theme) and `scroll-padding-top: 5rem;` (WCAG 2.2 AA *Focus Not Obscured* headroom for the upcoming shell/loading banner).
  - `body`: `background-color: var(--color-surface-subtle);` and `color: var(--color-ink);`.
  - `:focus-visible`: `outline: 2px solid var(--color-focus-ring); outline-offset: 2px;` (outline rather than `box-shadow`-only so Windows High Contrast / `forced-colors` preserves focus indicators).
  - `@media (prefers-reduced-motion: reduce)`: cap animation/transition durations to `0.01ms !important`, `animation-iteration-count: 1 !important`, and `scroll-behavior: auto !important`.
- Remove the three stray `dark:*` classes (`dark:bg-gray-900`, `dark:text-white`, `dark:text-gray-400`) in `pages/index.tsx` so the starter page honours ADR-001 immediately.

### 3. Replace `pages/api/hello.ts` with `pages/api/health.ts` and add `tests/api/health.test.ts`
- Delete `pages/api/hello.ts`.
- Create `pages/api/health.ts`:
  - Accept `GET` only; for any other HTTP method, set `res.setHeader("Allow", "GET")` and return `405` with `{ error: "Method Not Allowed" }`.
  - On `GET`, set `res.setHeader("Cache-Control", "no-store")` (health probes must not be cached) and return `200` with `{ status: "ok", timestamp: new Date().toISOString() }`.
  - Type responses with a clean discriminated union (`HealthResponse | ErrorResponse`).
- Create `tests/api/health.test.ts` (per ADR-003) with `/** @jest-environment node */`:
  - Verify `GET` returns `200`, `Cache-Control: no-store`, `status: "ok"`, and a valid ISO timestamp.
  - Verify non-`GET` methods (e.g. `POST`, `DELETE`) return `405`, `Allow: GET`, and `{ error: "Method Not Allowed" }`.

### 4. Add `.env.example` and update `.gitignore`
- Create `.env.example` documenting the optional server-only environment variable (no `NEXT_PUBLIC_*` prefix, no secrets):
  ```dotenv
  # Optional override for the upstream TheMealDB API base URL (server-side only).
  # Defaults to the official public v1 endpoint; overridden in local E2E stub runs.
  MEALDB_API_BASE_URL=https://www.themealdb.com/api/json/v1/1
  ```
- Add `!.env.example` directly beneath `.env*` in `.gitignore` so `.env.example` can be tracked while real `.env` / `.env.local` files stay ignored.

### 5. Add `typecheck` script to `package.json`
- Add `"typecheck": "tsc --noEmit"` to `scripts` in `package.json` so the decoupled Next.js 16 Standing Gate has explicit scripts for all four checks (`lint`, `typecheck`, `test`, `build`).

---

## Pitfalls & Guardrails

1. **Pages Router test-file collision:** Next.js Pages Router treats every `.ts`/`.tsx` file inside `pages/` as a route under default `pageExtensions`. Resolved via **ADR-003**: place route and API tests under `tests/pages/` and `tests/api/` while keeping component and library tests co-located.
2. **`.gitignore` wildcard blocking `.env.example`:** `.gitignore` currently lists `.env*`, which silently ignores `.env.example` unless `!.env.example` is explicitly opted back in.
3. **Node Jest environment alongside `jest.setup.js`:** `jest.setup.js` imports `@testing-library/jest-dom`; verify during `npm test` that `/** @jest-environment node */` in `tests/api/health.test.ts` runs cleanly without `window`/`document` errors.

---

## Verification Checklist (Standing Gate)

Run all four checks explicitly (Next.js 16 `next build` no longer runs ESLint):
- [ ] `npm run lint` — 0 warnings/errors.
- [ ] `npm run typecheck` (`tsc --noEmit`) — 0 errors.
- [ ] `npm test` — all starter component tests plus `tests/api/health.test.ts` pass.
- [ ] `npm run build` — production build succeeds and exposes `/api/health` (not `/api/hello`, and zero test routes).
- [ ] `git status` — confirms `.env.example` is tracked/unignored and `pages/api/hello.ts` is removed.
