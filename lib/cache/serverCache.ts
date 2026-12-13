import { LRUCache } from "lru-cache";
import {
  type CacheBackingStore,
  createNetlifyBlobsStore,
  isNetlifyBlobsEnvironment,
} from "./netlifyBlobsStore";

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
  backingStore?: CacheBackingStore;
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
 * Bounded, TTL-aware server-side cache adapter backed by `lru-cache` (L1) and an
 * optional distributed {@link CacheBackingStore} (L2, such as Netlify Blobs).
 * Designed behind a narrow Redis-portable contract so the service layer
 * remains decoupled from the underlying cache stores.
 */
export class ServerCache {
  private readonly cache: LRUCache<string, CacheEntry<unknown>>;
  private readonly maxEntries: number;
  private readonly now: () => number;
  private readonly backingStore?: CacheBackingStore;
  private hits = 0;
  private misses = 0;
  private invalidations = 0;

  constructor(options: ServerCacheOptions = {}) {
    const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
    assertValidMaxEntries(maxEntries);

    const now = options.now ?? (() => Date.now());
    this.maxEntries = maxEntries;
    this.now = now;
    this.backingStore = options.backingStore;
    this.cache = new LRUCache<string, CacheEntry<unknown>>({
      max: maxEntries,
      perf: { now },
      // Disable 1ms setTimeout debouncing so custom clocks and fake timers apply immediately.
      ttlResolution: 0,
    });
  }

  private async runBackingStoreOp<R>(
    operation: string,
    fn: () => Promise<R>,
    fallback: R,
  ): Promise<R> {
    try {
      return await fn();
    } catch (error: unknown) {
      console.warn(
        "[cache] Backing store operation failed; falling back to in-memory cache.",
        {
          operation,
          error: error instanceof Error ? error.name : "UnknownError",
        },
      );
      return fallback;
    }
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
   * Returns a cached value on L1/L2 hit, or awaits `fetcher` on miss and stores
   * the result when `ttlMs > 0` and `shouldCache` permits. Errors are never cached.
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

    const backingStore = this.backingStore;
    if (backingStore !== undefined) {
      const l2Entry = await this.runBackingStoreOp(
        "get",
        () => backingStore.get<T>(key),
        undefined,
      );
      if (l2Entry !== undefined) {
        const remainingTtlMs = l2Entry.expiresAt - this.now();
        if (remainingTtlMs > 0) {
          this.cache.set(key, { value: l2Entry.value }, { ttl: remainingTtlMs });
          this.hits += 1;
          return l2Entry.value;
        }
      }
    }

    this.misses += 1;
    const value = await fetcher();

    if (
      options.ttlMs > 0 &&
      (options.shouldCache ? options.shouldCache(value) : true)
    ) {
      this.cache.set(key, { value }, { ttl: options.ttlMs });
      if (backingStore !== undefined) {
        const expiresAt = this.now() + options.ttlMs;
        await this.runBackingStoreOp(
          "set",
          () => backingStore.set(key, { value, expiresAt }),
          undefined,
        );
      }
    }

    return value;
  }

  /**
   * Removes a single key from both L1 and L2 caches. Returns `true` if removed.
   */
  async invalidate(key: string): Promise<boolean> {
    const l1Deleted = this.cache.delete(key);
    const backingStore = this.backingStore;
    const l2Deleted =
      backingStore !== undefined
        ? await this.runBackingStoreOp(
            "delete",
            () => backingStore.delete(key),
            false,
          )
        : false;
    const deleted = l1Deleted || l2Deleted;
    if (deleted) {
      this.invalidations += 1;
    }
    return deleted;
  }

  /**
   * Removes all live entries whose keys start with `prefix` from L1 and L2.
   * An empty prefix is ignored and returns `0` to prevent accidental wipes.
   */
  async invalidateByPrefix(prefix: string): Promise<number> {
    if (prefix.length === 0) {
      return 0;
    }

    this.cache.purgeStale();
    const matchingKeys = [...this.cache.keys()].filter((key) =>
      key.startsWith(prefix),
    );
    for (const key of matchingKeys) {
      this.cache.delete(key);
    }

    const l1Removed = matchingKeys.length;
    const backingStore = this.backingStore;
    const l2Removed =
      backingStore !== undefined
        ? await this.runBackingStoreOp(
            "deleteByPrefix",
            () => backingStore.deleteByPrefix(prefix),
            0,
          )
        : 0;
    const removed = Math.max(l1Removed, l2Removed);
    this.invalidations += removed;
    return removed;
  }

  /**
   * Removes all entries from L1 and L2 caches and records removals as invalidations.
   */
  async clear(): Promise<void> {
    this.cache.purgeStale();
    const l1Removed = this.cache.size;
    this.cache.clear();
    const backingStore = this.backingStore;
    const l2Removed =
      backingStore !== undefined
        ? await this.runBackingStoreOp("clear", () => backingStore.clear(), 0)
        : 0;
    this.invalidations += Math.max(l1Removed, l2Removed);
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
      backingStore: isNetlifyBlobsEnvironment()
        ? createNetlifyBlobsStore()
        : undefined,
    });
  }
  return globalThis.__recipeFinderServerCache;
}
