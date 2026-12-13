/** @jest-environment node */

import type {
  BackingCacheEntry,
  CacheBackingStore,
} from "./netlifyBlobsStore";
import {
  DEFAULT_MAX_ENTRIES,
  ServerCache,
  getServerCache,
} from "./serverCache";

function createInMemoryBackingStore(): {
  store: CacheBackingStore;
  entries: Map<string, BackingCacheEntry<unknown>>;
} {
  const entries = new Map<string, BackingCacheEntry<unknown>>();
  const store: CacheBackingStore = {
    async get<T>(key: string) {
      const entry = entries.get(key);
      return entry as BackingCacheEntry<T> | undefined;
    },
    async set<T>(key: string, entry: BackingCacheEntry<T>) {
      entries.set(key, entry);
    },
    async delete(key: string) {
      return entries.delete(key);
    },
    async deleteByPrefix(prefix: string) {
      let removed = 0;
      for (const key of [...entries.keys()]) {
        if (key.startsWith(prefix)) {
          entries.delete(key);
          removed += 1;
        }
      }
      return removed;
    },
    async clear() {
      const removed = entries.size;
      entries.clear();
      return removed;
    },
  };
  return { store, entries };
}

describe("ServerCache", () => {
  const originalNetlify = process.env.NETLIFY;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    delete globalThis.__recipeFinderServerCache;
    if (originalNetlify === undefined) {
      delete process.env.NETLIFY;
    } else {
      process.env.NETLIFY = originalNetlify;
    }
  });

  describe("option validation", () => {
    it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
      "throws RangeError when maxEntries is %p",
      (invalidMaxEntries) => {
        expect(
          () => new ServerCache({ maxEntries: invalidMaxEntries }),
        ).toThrow(RangeError);
      },
    );

    it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])(
      "throws RangeError when set ttlMs is %p",
      (invalidTtlMs) => {
        const cache = new ServerCache();
        expect(() => cache.set("key", "value", invalidTtlMs)).toThrow(
          RangeError,
        );
      },
    );

    it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])(
      "throws RangeError before invoking fetcher when getOrSet ttlMs is %p",
      async (invalidTtlMs) => {
        const cache = new ServerCache();
        const fetcher = jest.fn(async () => "value");

        await expect(
          cache.getOrSet("key", fetcher, { ttlMs: invalidTtlMs }),
        ).rejects.toThrow(RangeError);
        expect(fetcher).not.toHaveBeenCalled();
      },
    );
  });

  describe("hits, misses, and falsy values", () => {
    it("tracks hits, misses, and size across get and getOrSet calls", async () => {
      const cache = new ServerCache({ maxEntries: 10 });
      const fetcher = jest.fn(async () => ["Beef", "Chicken"]);

      expect(cache.get("missing")).toBeUndefined();

      const first = await cache.getOrSet("categories:all", fetcher, {
        ttlMs: 60_000,
      });
      const second = await cache.getOrSet("categories:all", fetcher, {
        ttlMs: 60_000,
      });

      expect(first).toEqual(["Beef", "Chicken"]);
      expect(second).toEqual(["Beef", "Chicken"]);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(cache.getStats()).toEqual({
        size: 1,
        maxEntries: 10,
        hits: 1,
        misses: 2,
        invalidations: 0,
      });
    });

    it.each([null, 0, "", false])(
      "treats cached falsy value %p as a genuine hit in get and getOrSet",
      async (falsyValue) => {
        const cache = new ServerCache();
        const fetcher = jest.fn(async () => falsyValue);

        expect(await cache.getOrSet("falsy", fetcher, { ttlMs: 5_000 })).toBe(
          falsyValue,
        );
        expect(await cache.getOrSet("falsy", fetcher, { ttlMs: 5_000 })).toBe(
          falsyValue,
        );
        expect(fetcher).toHaveBeenCalledTimes(1);

        cache.set("direct", falsyValue, 5_000);
        expect(cache.get("direct")).toBe(falsyValue);
        expect(cache.getStats().hits).toBe(2);
      },
    );
  });

  describe("TTL expiry and zero-TTL guard", () => {
    it("expires entries independently according to their per-entry TTL", async () => {
      const cache = new ServerCache();
      const shortFetcher = jest.fn(async () => "short-v1");
      const longFetcher = jest.fn(async () => "long-v1");

      await cache.getOrSet("search:beef", shortFetcher, { ttlMs: 1_000 });
      await cache.getOrSet("categories:list", longFetcher, { ttlMs: 10_000 });

      jest.advanceTimersByTime(1_001);

      expect(cache.get("search:beef")).toBeUndefined();
      expect(cache.get("categories:list")).toBe("long-v1");

      shortFetcher.mockResolvedValueOnce("short-v2");
      expect(
        await cache.getOrSet("search:beef", shortFetcher, { ttlMs: 1_000 }),
      ).toBe("short-v2");
      expect(shortFetcher).toHaveBeenCalledTimes(2);
      expect(longFetcher).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(10_000);
      expect(cache.get("categories:list")).toBeUndefined();
    });

    it("does not cache indefinitely when ttlMs is 0 and deletes any prior entry", async () => {
      const cache = new ServerCache();
      cache.set("meal:52772", "Teriyaki Chicken", 60_000);
      expect(cache.get("meal:52772")).toBe("Teriyaki Chicken");

      cache.set("meal:52772", "Should Not Persist", 0);
      expect(cache.get("meal:52772")).toBeUndefined();
      expect(cache.getStats().size).toBe(0);

      const fetcher = jest
        .fn<Promise<string>, []>()
        .mockResolvedValueOnce("first")
        .mockResolvedValueOnce("second");

      expect(await cache.getOrSet("no-cache", fetcher, { ttlMs: 0 })).toBe(
        "first",
      );
      expect(await cache.getOrSet("no-cache", fetcher, { ttlMs: 0 })).toBe(
        "second",
      );
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(cache.getStats().size).toBe(0);
    });

    it("uses an injected clock function when provided", () => {
      let currentTime = 1_000;
      const cache = new ServerCache({ now: () => currentTime });

      cache.set("clock-key", "alive", 500);
      expect(cache.get("clock-key")).toBe("alive");

      currentTime = 1_501;
      expect(cache.get("clock-key")).toBeUndefined();
    });
  });

  describe("bounded LRU eviction", () => {
    it("evicts the least-recently-used key when maxEntries is exceeded", async () => {
      const cache = new ServerCache({ maxEntries: 2 });

      cache.set("a", 1, 60_000);
      cache.set("b", 2, 60_000);

      // Promote "a" via get so "b" becomes least recently used.
      expect(cache.get("a")).toBe(1);

      cache.set("c", 3, 60_000);
      expect(cache.get("b")).toBeUndefined();
      expect(cache.get("a")).toBe(1);
      expect(cache.get("c")).toBe(3);

      // Promote "a" via getOrSet so "c" is evicted when "d" is added.
      const unusedFetcher = jest.fn(async () => 99);
      expect(await cache.getOrSet("a", unusedFetcher, { ttlMs: 60_000 })).toBe(
        1,
      );
      expect(unusedFetcher).not.toHaveBeenCalled();

      cache.set("d", 4, 60_000);
      expect(cache.get("c")).toBeUndefined();
      expect(cache.get("a")).toBe(1);
      expect(cache.get("d")).toBe(4);
    });
  });

  describe("error handling and shouldCache opt-out", () => {
    it("propagates fetcher errors without caching and retries on the next call", async () => {
      const cache = new ServerCache();
      const fetcher = jest
        .fn<Promise<string>, []>()
        .mockRejectedValueOnce(new Error("Upstream unavailable"))
        .mockResolvedValueOnce("Recovered meal");

      await expect(
        cache.getOrSet("search:pasta", fetcher, { ttlMs: 60_000 }),
      ).rejects.toThrow("Upstream unavailable");

      expect(cache.getStats().size).toBe(0);

      await expect(
        cache.getOrSet("search:pasta", fetcher, { ttlMs: 60_000 }),
      ).resolves.toBe("Recovered meal");
      expect(fetcher).toHaveBeenCalledTimes(2);
    });

    it("skips caching when shouldCache returns false", async () => {
      const cache = new ServerCache();
      const fetcher = jest
        .fn<Promise<string[]>, []>()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(["52772"]);

      const first = await cache.getOrSet("filter:c:unknown", fetcher, {
        ttlMs: 60_000,
        shouldCache: (items) => items.length > 0,
      });
      expect(first).toEqual([]);
      expect(cache.getStats().size).toBe(0);

      const second = await cache.getOrSet("filter:c:unknown", fetcher, {
        ttlMs: 60_000,
        shouldCache: (items) => items.length > 0,
      });
      const third = await cache.getOrSet("filter:c:unknown", fetcher, {
        ttlMs: 60_000,
        shouldCache: (items) => items.length > 0,
      });

      expect(second).toEqual(["52772"]);
      expect(third).toEqual(["52772"]);
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(cache.getStats().size).toBe(1);
    });
  });

  describe("invalidation strategies", () => {
    it("invalidates a single key and tracks invalidations", async () => {
      const cache = new ServerCache();
      cache.set("meal:1", "Pie", 60_000);

      expect(await cache.invalidate("meal:1")).toBe(true);
      expect(await cache.invalidate("meal:1")).toBe(false);
      expect(cache.get("meal:1")).toBeUndefined();
      expect(cache.getStats()).toMatchObject({
        size: 0,
        invalidations: 1,
      });
    });

    it("invalidates only live keys matching a non-empty prefix and ignores an empty prefix", async () => {
      const cache = new ServerCache();
      cache.set("filter:c:beef", ["1"], 60_000);
      cache.set("filter:a:italian", ["2"], 60_000);
      cache.set("filter:expired", ["3"], 500);
      cache.set("categories:all", ["Beef"], 60_000);

      jest.advanceTimersByTime(600);

      expect(await cache.invalidateByPrefix("")).toBe(0);
      expect(cache.getStats().size).toBe(3);

      const removed = await cache.invalidateByPrefix("filter:");
      expect(removed).toBe(2);
      expect(cache.get("filter:c:beef")).toBeUndefined();
      expect(cache.get("filter:a:italian")).toBeUndefined();
      expect(cache.get("categories:all")).toEqual(["Beef"]);
      expect(cache.getStats()).toMatchObject({
        size: 1,
        invalidations: 2,
      });
    });

    it("clears all live entries and adds only live removals to invalidations", async () => {
      const cache = new ServerCache();
      cache.set("live-1", "a", 60_000);
      cache.set("live-2", "b", 60_000);
      cache.set("stale-1", "c", 500);

      jest.advanceTimersByTime(600);
      await cache.clear();

      expect(cache.get("live-1")).toBeUndefined();
      expect(cache.get("live-2")).toBeUndefined();
      expect(cache.getStats()).toMatchObject({
        size: 0,
        invalidations: 2,
      });
    });
  });

  describe("backing store (L2) integration", () => {
    it("hydrates L1 with remaining TTL on L2 hit without calling fetcher or re-reading L2", async () => {
      let currentTime = 10_000;
      const { store, entries } = createInMemoryBackingStore();
      const getSpy = jest.spyOn(store, "get");
      const setSpy = jest.spyOn(store, "set");
      entries.set("mealdb:categories", {
        value: ["Beef", "Seafood"],
        expiresAt: 15_000,
      });

      const cache = new ServerCache({
        now: () => currentTime,
        backingStore: store,
      });
      const fetcher = jest.fn(async () => ["Unused"]);

      const first = await cache.getOrSet("mealdb:categories", fetcher, {
        ttlMs: 60_000,
      });
      expect(first).toEqual(["Beef", "Seafood"]);
      expect(fetcher).not.toHaveBeenCalled();
      expect(getSpy).toHaveBeenCalledTimes(1);
      expect(setSpy).not.toHaveBeenCalled();

      // Second read hits L1 directly without touching L2.
      currentTime = 14_999;
      const second = await cache.getOrSet("mealdb:categories", fetcher, {
        ttlMs: 60_000,
      });
      expect(second).toEqual(["Beef", "Seafood"]);
      expect(getSpy).toHaveBeenCalledTimes(1);
      expect(cache.getStats().hits).toBe(2);

      // Once remaining TTL expires, L1 expires and L2 entry is stale.
      currentTime = 15_001;
      expect(cache.get("mealdb:categories")).toBeUndefined();
      fetcher.mockResolvedValueOnce(["Fresh"]);
      expect(
        await cache.getOrSet("mealdb:categories", fetcher, { ttlMs: 60_000 }),
      ).toEqual(["Fresh"]);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(setSpy).toHaveBeenCalledWith("mealdb:categories", {
        value: ["Fresh"],
        expiresAt: 75_001,
      });
    });

    it("falls through to fetcher when L2 returns an already-expired entry", async () => {
      const { store, entries } = createInMemoryBackingStore();
      entries.set("mealdb:stale", {
        value: ["Old"],
        expiresAt: 1_000,
      });

      const cache = new ServerCache({ now: () => 1_000, backingStore: store });
      const fetcher = jest.fn(async () => ["Fresh"]);

      await expect(
        cache.getOrSet("mealdb:stale", fetcher, { ttlMs: 5_000 }),
      ).resolves.toEqual(["Fresh"]);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(entries.get("mealdb:stale")).toEqual({
        value: ["Fresh"],
        expiresAt: 6_000,
      });
    });

    it("skips L2 writes when ttlMs is 0 or shouldCache returns false", async () => {
      const { store, entries } = createInMemoryBackingStore();
      const setSpy = jest.spyOn(store, "set");
      const cache = new ServerCache({ now: () => 1_000, backingStore: store });

      await cache.getOrSet("zero-ttl", async () => "x", { ttlMs: 0 });
      await cache.getOrSet("opt-out", async () => [], {
        ttlMs: 60_000,
        shouldCache: (items) => items.length > 0,
      });

      expect(setSpy).not.toHaveBeenCalled();
      expect(entries.size).toBe(0);
    });

    it("invalidates and clears across both cold-L1 and warm-L1+L2 without double-counting", async () => {
      const { store, entries } = createInMemoryBackingStore();
      entries.set("mealdb:detail:1", { value: "One", expiresAt: 60_000 });
      entries.set("mealdb:filter:a", { value: "A", expiresAt: 60_000 });
      entries.set("mealdb:filter:b", { value: "B", expiresAt: 60_000 });

      const cache = new ServerCache({ now: () => 1_000, backingStore: store });
      // Warm only one entry in L1 to test Math.max(l1Removed, l2Removed).
      cache.set("mealdb:filter:a", "A", 60_000);

      expect(await cache.invalidate("mealdb:detail:1")).toBe(true);
      expect(await cache.invalidate("mealdb:detail:1")).toBe(false);
      expect(await cache.invalidateByPrefix("mealdb:filter:")).toBe(2);
      expect(entries.size).toBe(0);

      await cache.getOrSet("mealdb:categories", async () => ["Beef"], {
        ttlMs: 60_000,
      });
      expect(entries.size).toBe(1);
      await cache.clear();
      expect(entries.size).toBe(0);
      expect(cache.getStats()).toMatchObject({
        size: 0,
        invalidations: 4,
      });
    });

    it("logs PII-safe warnings and falls back to L1 when backing store operations fail", async () => {
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
      const failingStore: CacheBackingStore = {
        async get() {
          throw new Error("secret-query-should-not-appear");
        },
        async set() {
          throw "non-error-failure";
        },
        async delete() {
          throw new TypeError("delete failed");
        },
        async deleteByPrefix() {
          throw new Error("list failed");
        },
        async clear() {
          throw new Error("clear failed");
        },
      };

      const cache = new ServerCache({
        now: () => 1_000,
        backingStore: failingStore,
      });

      const fetched = await cache.getOrSet(
        "mealdb:search:chicken",
        async () => ["Chicken"],
        { ttlMs: 60_000 },
      );
      expect(fetched).toEqual(["Chicken"]);
      expect(cache.get("mealdb:search:chicken")).toEqual(["Chicken"]);

      expect(await cache.invalidate("mealdb:search:chicken")).toBe(true);
      cache.set("mealdb:filter:c:beef", ["Beef"], 60_000);
      expect(await cache.invalidateByPrefix("mealdb:filter:")).toBe(1);
      cache.set("mealdb:other", "x", 60_000);
      await cache.clear();

      expect(warnSpy).toHaveBeenCalledTimes(5);
      for (const call of warnSpy.mock.calls) {
        const serialised = JSON.stringify(call);
        expect(serialised).not.toContain("chicken");
        expect(serialised).not.toContain("secret-query-should-not-appear");
      }
      expect(warnSpy).toHaveBeenCalledWith(
        "[cache] Backing store operation failed; falling back to in-memory cache.",
        { operation: "set", error: "UnknownError" },
      );
    });
  });

  describe("globalThis singleton", () => {
    it("returns the same instance across calls and preserves cached entries", () => {
      const first = getServerCache();
      first.set("categories:all", ["Beef", "Seafood"], 60_000);

      const second = getServerCache();
      expect(second).toBe(first);
      expect(globalThis.__recipeFinderServerCache).toBe(first);
      expect(second.get("categories:all")).toEqual(["Beef", "Seafood"]);
      expect(second.getStats().maxEntries).toBe(DEFAULT_MAX_ENTRIES);
    });

    it("wires the Netlify Blobs backing store automatically when running on Netlify", async () => {
      process.env.NETLIFY = "true";
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

      const cache = getServerCache();
      const fetcher = jest.fn(async () => ["Beef"]);
      // Outside a live Netlify runtime, @netlify/blobs throws MissingBlobsEnvironmentError,
      // which ServerCache catches and degrades gracefully to L1 without throwing.
      await expect(
        cache.getOrSet("mealdb:categories", fetcher, { ttlMs: 60_000 }),
      ).resolves.toEqual(["Beef"]);

      expect(warnSpy).toHaveBeenCalledWith(
        "[cache] Backing store operation failed; falling back to in-memory cache.",
        expect.objectContaining({
          operation: "get",
          error: "MissingBlobsEnvironmentError",
        }),
      );
    });
  });
});
