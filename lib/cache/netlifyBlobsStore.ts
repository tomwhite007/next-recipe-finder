import { getStore } from "@netlify/blobs";

export const DEFAULT_NETLIFY_BLOBS_STORE_NAME = "recipe-finder-cache";
export const MAX_BLOB_KEY_BYTES = 512;

/** Serialised cache envelope adding an explicit expiry timestamp for Netlify Blobs. */
export interface BackingCacheEntry<T = unknown> {
  value: T;
  expiresAt: number;
}

/** Narrow, Redis-portable cache backing store contract consumed by {@link ServerCache}. */
export interface CacheBackingStore {
  get<T>(key: string): Promise<BackingCacheEntry<T> | undefined>;
  set<T>(key: string, entry: BackingCacheEntry<T>): Promise<void>;
  delete(key: string): Promise<boolean>;
  deleteByPrefix(prefix: string): Promise<number>;
  clear(): Promise<number>;
}

/** Minimal subset of `@netlify/blobs`'s `Store` used here, enabling mock-store unit tests. */
export interface NetlifyBlobStoreClient {
  get(key: string, options: { type: "json" }): Promise<unknown>;
  setJSON(key: string, data: unknown): Promise<unknown>;
  getMetadata(key: string): Promise<unknown | null>;
  delete(key: string): Promise<void>;
  deleteAll(): Promise<{ deletedBlobs: number }>;
  list(options: {
    prefix?: string;
    paginate: true;
  }): AsyncIterable<{ blobs: Array<{ key: string }> }>;
}

export interface NetlifyBlobsStoreOptions {
  storeName?: string;
  now?: () => number;
  getStoreFn?: () => NetlifyBlobStoreClient;
}

export function isNetlifyBlobsEnvironment(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(env.NETLIFY_BLOBS_CONTEXT || env.NETLIFY === "true");
}

/** Percent-encodes URL delimiters and dots whilst preserving prefixes; skips oversized keys (> 512 bytes). */
export function encodeBlobKey(key: string): string | null {
  if (key.length === 0) {
    return null;
  }

  const encoded = encodeURIComponent(key).replace(/\./g, "%2E");
  return Buffer.byteLength(encoded, "utf8") <= MAX_BLOB_KEY_BYTES
    ? encoded
    : null;
}

function isBackingCacheEntry(value: unknown): value is BackingCacheEntry<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    "value" in value &&
    "expiresAt" in value &&
    typeof value.expiresAt === "number" &&
    Number.isFinite(value.expiresAt)
  );
}

/**
 * Creates an L2 {@link CacheBackingStore} backed by Netlify Blobs, resolving
 * `getStore()` lazily per request so `NETLIFY_BLOBS_CONTEXT` is always present.
 */
export function createNetlifyBlobsStore(
  options: NetlifyBlobsStoreOptions = {},
): CacheBackingStore {
  const storeName = options.storeName ?? DEFAULT_NETLIFY_BLOBS_STORE_NAME;
  const now = options.now ?? (() => Date.now());
  const resolveStore = options.getStoreFn ?? (() => getStore(storeName));

  return {
    async get<T>(key: string): Promise<BackingCacheEntry<T> | undefined> {
      const blobKey = encodeBlobKey(key);
      if (blobKey === null) {
        return undefined;
      }

      const store = resolveStore();
      const raw: unknown = await store.get(blobKey, { type: "json" });
      if (!isBackingCacheEntry(raw)) {
        return undefined;
      }

      if (raw.expiresAt <= now()) {
        await store.delete(blobKey);
        return undefined;
      }

      return { value: raw.value as T, expiresAt: raw.expiresAt };
    },

    async set<T>(key: string, entry: BackingCacheEntry<T>): Promise<void> {
      const blobKey = encodeBlobKey(key);
      if (blobKey !== null) {
        await resolveStore().setJSON(blobKey, entry);
      }
    },

    async delete(key: string): Promise<boolean> {
      const blobKey = encodeBlobKey(key);
      if (blobKey === null) {
        return false;
      }

      const store = resolveStore();
      if ((await store.getMetadata(blobKey)) === null) {
        return false;
      }

      await store.delete(blobKey);
      return true;
    },

    async deleteByPrefix(prefix: string): Promise<number> {
      const encodedPrefix = encodeBlobKey(prefix);
      if (encodedPrefix === null) {
        return 0;
      }

      const store = resolveStore();
      const keys: string[] = [];
      for await (const page of store.list({
        prefix: encodedPrefix,
        paginate: true,
      })) {
        for (const blob of page.blobs) {
          keys.push(blob.key);
        }
      }

      await Promise.all(keys.map((blobKey) => store.delete(blobKey)));
      return keys.length;
    },

    async clear(): Promise<number> {
      const { deletedBlobs } = await resolveStore().deleteAll();
      return deletedBlobs;
    },
  };
}
