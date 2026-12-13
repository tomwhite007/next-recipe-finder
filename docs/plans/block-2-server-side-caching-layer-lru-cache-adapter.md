# Block 2: Server-Side Caching Layer (`lru-cache` Adapter Simulating Redis)

**Source Plan:** `docs/Assessment-Plan.md` (Block 2, refined by ADR-005)  
**Related ADRs:** `docs/DECISIONS.md` ([ADR-003](../DECISIONS.md#adr-003-hybrid-test-placement-co-located-modules-and-top-level-tests-for-routes), [ADR-005](../DECISIONS.md#adr-005-bounded-in-memory-cache-adapter-via-lru-cache-simulating-redis))  
**Requirements Covered:** `REQUIREMENTS.md` 6.1–6.3, 8.1 (caching tests), General Must Haves (TypeScript)  
**Suggested Commit:** `feat(cache): add lru-cache server adapter with TTL and invalidation`

---

## Goal

Implement a concise (~70–90 lines), bounded, observable server-side API response cache in `lib/cache/serverCache.ts` that wraps the zero-dependency `lru-cache` library behind a Redis-shaped adapter contract—attached to `globalThis` (so it survives Next.js development HMR) with per-entry TTL expiry, explicit key/prefix/full invalidation, and deterministic Jest fake-timer unit tests.

In production, this upstream data-cache layer would be backed by **Redis** (or a managed equivalent such as Upstash Redis / Netlify Blobs) so cached API responses are shared across serverless instances. Here, `lru-cache` simulates Redis locally with zero external infrastructure while keeping the service layer decoupled behind `ServerCache`. Page-level stale-while-revalidate is handled separately at the CDN/HTTP layer via `Cache-Control` headers in Blocks 6–7.

---

## Scope & Non-Goals

- **In scope:** Installing `lru-cache` (exact-pinned via `.npmrc`), creating the thin `ServerCache` adapter in `lib/cache/serverCache.ts`, and adding co-located unit tests in `lib/cache/serverCache.test.ts` (per ADR-003).
- **Out of scope:** Hand-rolled LRU eviction, background SWR promises, or singleflight concurrency machinery (intentionally avoided per ADR-005); TheMealDB HTTP client, tiered endpoint TTL policy values (24h for categories/areas vs 5m for search/filter/detail), and `MEALDB_API_BASE_URL` configuration (Block 3); HTTP `Cache-Control` / `Netlify-CDN-Cache-Control` SSR headers (Blocks 6–7); and production Redis migration notes in `README.md` (Block 7b).

---

## Ordered Implementation Steps

### 1. Install `lru-cache` and verify toolchain compatibility
- Install `lru-cache` via `npm install lru-cache` (honouring `.npmrc` `save-exact=true`).
- Confirm zero peer-dependency warnings and clean resolution with `typescript@6.0.3`, `eslint@10.16.0`, `jest@30.5.2`, and Node 22 LTS compatibility.

### 2. Define cache contracts, defaults, and option guards in `lib/cache/serverCache.ts`
- Export `DEFAULT_MAX_ENTRIES = 200` and object-shape `interface`s (honouring `typescript-conventions.md` with zero `any`):
  ```ts
  export interface ServerCacheOptions {
    maxEntries?: number;
    now?: () => number;
  }

  export interface GetOrSetOptions<T> {
    ttlMs: number;
    shouldCache?: (value: T) => boolean;
  }

  export interface CacheStats {
    size: number;
    maxEntries: number;
    hits: number;
    misses: number;
    invalidations: number;
  }
  ```
- Define a private wrapper `interface CacheEntry<T> { value: T; }` so `LRUCache<string, CacheEntry<unknown>>` satisfies `lru-cache`'s non-nullish `V extends {}` generic constraint while safely caching `null`, `0`, `""`, and `false` values.
- Validate numeric options explicitly:
  - `maxEntries`: must be a positive integer (`Number.isInteger(maxEntries) && maxEntries >= 1`); throw `RangeError` otherwise.
  - `ttlMs`: must be a finite non-negative number (`Number.isFinite(ttlMs) && ttlMs >= 0`); throw `RangeError` otherwise.
- Configure `new LRUCache<string, CacheEntry<unknown>>({ max: maxEntries, perf: { now } })` where `now` defaults to `() => Date.now()` (a closure rather than a bare `Date.now` reference so `jest.useFakeTimers()` intercepts timestamps deterministically).

### 3. Implement the `ServerCache` adapter in `lib/cache/serverCache.ts`
- Keep the implementation concise, readable (~70–90 lines), and easy to swap for a Redis client later:
  - **`get<T>(key: string): T | undefined`:**
    - Calls `this.cache.get(key)`.
    - If `entry === undefined`, increments `misses` and returns `undefined`.
    - Otherwise increments `hits` and returns `entry.value as T`.
  - **`set<T>(key: string, value: T, ttlMs: number): void`:**
    - Validates `ttlMs`.
    - **Zero-TTL guard:** if `ttlMs === 0`, delete any existing entry for `key` (`this.cache.delete(key)`) and return without calling `this.cache.set(...)` (important because `lru-cache` treats `{ ttl: 0 }` as "no expiration / live forever").
    - Otherwise calls `this.cache.set(key, { value }, { ttl: ttlMs })`.
  - **`async getOrSet<T>(key: string, fetcher: () => Promise<T>, options: GetOrSetOptions<T>): Promise<T>`:**
    - Validates `options.ttlMs` up front.
    - Reads `const entry = this.cache.get(key)`.
    - If `entry !== undefined`: increments `hits` and returns `entry.value as T` without calling `fetcher`.
    - Otherwise increments `misses` and awaits `const value = await fetcher()` (any thrown error propagates naturally and is **never** cached).
    - If `options.ttlMs > 0` and `(options.shouldCache ? options.shouldCache(value) : true)`, calls `this.cache.set(key, { value }, { ttl: options.ttlMs })`.
    - Returns `value`.
  - **Explicit invalidation strategies (Req 6.2):**
    - `invalidate(key: string): boolean` — calls `this.cache.delete(key)`; if `true`, increments `invalidations` and returns `true`; otherwise returns `false`.
    - `invalidateByPrefix(prefix: string): number` — returns `0` immediately when `prefix.length === 0` (preventing accidental full-cache wipes; reserve full resets for `clear()`). Otherwise collects matching keys (`[...this.cache.keys()].filter((key) => key.startsWith(prefix))`), deletes each via `this.cache.delete(key)`, increments `invalidations` by the deleted count, and returns that count.
    - `clear(): void` — counts active entries (`this.cache.purgeStale()` then `this.cache.size` or `this.cache.size` before clearing), increments `invalidations` by that count, and calls `this.cache.clear()`.
  - **`getStats(): CacheStats`:**
    - Calls `this.cache.purgeStale()` (so `size` reflects live, non-expired entries) and returns `{ size: this.cache.size, maxEntries: this.maxEntries, hits: this.hits, misses: this.misses, invalidations: this.invalidations }`.

### 4. Expose the `globalThis`-backed HMR-safe singleton in `lib/cache/serverCache.ts`
- Declare a strictly typed global slot (`declare global { var __recipeFinderServerCache: ServerCache | undefined; }`) so the cache survives Next.js development HMR reloads with zero `any` casts.
- Export `getServerCache(): ServerCache`:
  - Returns `globalThis.__recipeFinderServerCache` if already initialised; otherwise creates `new ServerCache({ maxEntries: DEFAULT_MAX_ENTRIES })`, stores it on `globalThis.__recipeFinderServerCache`, and returns it.
  - Keeping `ServerCache` directly constructible lets Block 3 and unit tests inject isolated cache instances cleanly.

### 5. Write deterministic unit tests in `lib/cache/serverCache.test.ts`
- Add `/** @jest-environment node */` at line 1 (per ADR-003 and `engineering-standards.md`).
- Use `jest.useFakeTimers()` with `afterEach(() => { jest.useRealTimers(); })`, and clean up `globalThis.__recipeFinderServerCache` after singleton tests.
- Cover all behaviours and boundary conditions:
  - **Cache hits, misses, and falsy/null values:** `getOrSet` calls `fetcher` once on a miss, serves subsequent reads from cache without calling `fetcher`, updates `hits`/`misses`, and treats cached `null`, `0`, `""`, and `false` as genuine hits.
  - **Tiered/per-entry TTL expiry:** entries stored with different TTLs (e.g., short vs long) expire independently when advancing fake timers past each TTL; `ttlMs: 0` skips caching (and clears any prior entry) rather than caching forever; invalid `maxEntries` or `ttlMs` throw `RangeError`.
  - **Bounded LRU eviction:** exceeding `maxEntries` evicts the least-recently-used key; accessing a key via `get` or `getOrSet` promotes it and keeps it from being evicted ahead of older unused keys.
  - **Error handling & `shouldCache` opt-out:** rejected `fetcher` calls propagate errors without caching them (subsequent call retries); `shouldCache: () => false` returns the fetched value without storing it in cache (supporting Block 3's zero negative-caching option for empty results).
  - **Invalidation strategies:** `invalidate(key)` removes a single key and returns `true`/`false`; `invalidateByPrefix(prefix)` removes only matching keys (e.g., `filter:` without touching `categories:`) and returns `0` for an empty prefix `""`; `clear()` empties all entries and updates `invalidations` / `size`.
  - **`globalThis` singleton:** `getServerCache()` returns the same instance across repeated calls and persists entries via `globalThis.__recipeFinderServerCache`.

---

## Pitfalls & Guardrails

1. **`lru-cache` treats `{ ttl: 0 }` as infinite lifetime:** Never pass `{ ttl: 0 }` to `LRUCache.set()`; guard `ttlMs === 0` in `ServerCache.set` and `getOrSet` so zero TTL means "do not cache" (and deletes any existing entry for that key).
2. **`lru-cache` forbids `null`/`undefined` as raw values (`V extends {}`):** Always box stored values inside `{ value }` (`CacheEntry<T>`) so `null`, `0`, `""`, and `false` remain valid cache hits under TypeScript `strict: true`.
3. **Fake timers with `lru-cache`:** `lru-cache` defaults to `performance.now()` captured at import time; pass `perf: { now }` with default `now = () => Date.now()` so `jest.useFakeTimers()` + `jest.advanceTimersByTime(...)` work deterministically without flaky real-time delays.
4. **Empty-prefix wipe hazard:** Guard `invalidateByPrefix("")` to return `0` rather than matching every key via `key.startsWith("")`; reserve full wipes for explicit `clear()`.
5. **Never cache upstream errors:** Let `fetcher()` rejections propagate straight out of `getOrSet` without touching `this.cache.set(...)`, so Block 3 can surface a clean error result and retry on the next request.
6. **Keep `lru-cache` encapsulated inside `lib/cache/serverCache.ts`:** Never import `lru-cache` outside this adapter file so swapping to Redis or Netlify Blobs in production remains a single-file change.

---

## Verification Checklist (Standing Gate)

Run all four checks explicitly (Next.js 16 `next build` no longer runs ESLint):
- [ ] `npm run lint` — 0 warnings/errors.
- [ ] `npm run typecheck` (`tsc --noEmit`) — 0 errors.
- [ ] `npm test` — all existing tests plus `lib/cache/serverCache.test.ts` pass with deterministic fake timers.
- [ ] `npm run build` — production build succeeds cleanly.
- [ ] `git status` — confirms only `package.json`, `package-lock.json` (`lru-cache`), `lib/cache/serverCache.ts`, and `lib/cache/serverCache.test.ts` are added/modified.
