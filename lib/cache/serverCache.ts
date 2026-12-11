import { LRUCache } from "lru-cache";

/**
 * Default maximum number of entries retained in the server cache.
 */
export const DEFAULT_MAX_ENTRIES = 200;

/**
 * Configuration options for constructing a {@link ServerCache} instance.
 */
export interface ServerCacheOptions {
  maxEntries?: number;
  now?: () => number;
}

/**
 * Options controlling cache population on a {@link ServerCache.getOrSet} miss.
 */
export interface GetOrSetOptions<T> {
  ttlMs: number;
  shouldCache?: (value: T) => boolean;
}

/**
 * Runtime metrics snapshot returned by {@link ServerCache.getStats}.
 */
export interface CacheStats {
  size: number;
  maxEntries: number;
  hits: number;
  misses: number;
  invalidations: number;
}

interface CacheEntry<T> {
  value: T;
}

function assertValidMaxEntries(maxEntries: number): void {
  if (!Number.isInteger(maxEntries) || maxEntries < 1) {
    throw new RangeError("maxEntries must be a positive integer");
  }
}

function assertValidTtlMs(ttlMs: number): void {
  if (!Number.isFinite(ttlMs) || ttlMs < 0) {
    throw new RangeError("ttlMs must be a finite non-negative number");
  }
}

/**
 * Bounded, TTL-aware server-side cache adapter backed by `lru-cache`.
 * Designed to simulate Redis locally behind a narrow contract so the service
 * layer remains decoupled from the underlying cache store.
 */
export class ServerCache {
  private readonly cache: LRUCache<string, CacheEntry<unknown>>;
  private readonly maxEntries: number;
  private hits = 0;
  private misses = 0;
  private invalidations = 0;

  constructor(options: ServerCacheOptions = {}) {
    const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
    assertValidMaxEntries(maxEntries);

    const now = options.now ?? (() => Date.now());
    this.maxEntries = maxEntries;
    this.cache = new LRUCache<string, CacheEntry<unknown>>({
      max: maxEntries,
      perf: { now },
      // Disable 1ms setTimeout debouncing so custom clocks and fake timers apply immediately.
      ttlResolution: 0,
    });
  }

  /**
   * Returns the cached value for `key`, or `undefined` if absent or expired.
   */
  get<T>(key: string): T | undefined {
    const entry = this.cache.get(key);
    if (entry === undefined) {
      this.misses += 1;
      return undefined;
    }

    this.hits += 1;
    return entry.value as T;
  }

  /**
   * Stores `value` under `key` for `ttlMs` milliseconds.
   * A zero TTL deletes any existing entry instead of caching indefinitely.
   */
  set<T>(key: string, value: T, ttlMs: number): void {
    assertValidTtlMs(ttlMs);

    if (ttlMs === 0) {
      this.cache.delete(key);
      return;
    }

    this.cache.set(key, { value }, { ttl: ttlMs });
  }

  /**
   * Returns a cached value on hit, or awaits `fetcher` on miss and caches the
   * result when `ttlMs > 0` and `shouldCache` permits. Errors are never cached.
   */
  async getOrSet<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: GetOrSetOptions<T>,
  ): Promise<T> {
    assertValidTtlMs(options.ttlMs);

    const entry = this.cache.get(key);
    if (entry !== undefined) {
      this.hits += 1;
      return entry.value as T;
    }

    this.misses += 1;
    const value = await fetcher();

    if (
      options.ttlMs > 0 &&
      (options.shouldCache ? options.shouldCache(value) : true)
    ) {
      this.cache.set(key, { value }, { ttl: options.ttlMs });
    }

    return value;
  }

  /**
   * Removes a single key from the cache. Returns `true` if a key was removed.
   */
  invalidate(key: string): boolean {
    const deleted = this.cache.delete(key);
    if (deleted) {
      this.invalidations += 1;
    }
    return deleted;
  }

  /**
   * Removes all live entries whose keys start with `prefix`.
   * An empty prefix is ignored and returns `0` to prevent accidental wipes.
   */
  invalidateByPrefix(prefix: string): number {
    if (prefix.length === 0) {
      return 0;
    }

    this.cache.purgeStale();
    const matchingKeys = [...this.cache.keys()].filter((key) =>
      key.startsWith(prefix),
    );
    let removed = 0;

    for (const key of matchingKeys) {
      if (this.cache.delete(key)) {
        removed += 1;
      }
    }

    this.invalidations += removed;
    return removed;
  }

  /**
   * Removes all entries from the cache and records live removals as invalidations.
   */
  clear(): void {
    this.cache.purgeStale();
    this.invalidations += this.cache.size;
    this.cache.clear();
  }

  /**
   * Purges expired entries and returns current size and counter metrics.
   */
  getStats(): CacheStats {
    this.cache.purgeStale();
    return {
      size: this.cache.size,
      maxEntries: this.maxEntries,
      hits: this.hits,
      misses: this.misses,
      invalidations: this.invalidations,
    };
  }
}

declare global {
  var __recipeFinderServerCache: ServerCache | undefined;
}

/**
 * Returns the process-wide `ServerCache` singleton, attached to `globalThis`
 * so cached entries survive Next.js development HMR reloads.
 */
export function getServerCache(): ServerCache {
  if (!globalThis.__recipeFinderServerCache) {
    globalThis.__recipeFinderServerCache = new ServerCache({
      maxEntries: DEFAULT_MAX_ENTRIES,
    });
  }
  return globalThis.__recipeFinderServerCache;
}
