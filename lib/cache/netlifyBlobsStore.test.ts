/** @jest-environment node */

import { getStore } from "@netlify/blobs";
import {
  DEFAULT_NETLIFY_BLOBS_STORE_NAME,
  MAX_BLOB_KEY_BYTES,
  type NetlifyBlobStoreClient,
  createNetlifyBlobsStore,
  encodeBlobKey,
  isNetlifyBlobsEnvironment,
} from "./netlifyBlobsStore";

jest.mock("@netlify/blobs", () => ({
  getStore: jest.fn(),
}));

const mockedGetStore = jest.mocked(getStore);

interface MockClientHandle {
  client: NetlifyBlobStoreClient;
  backingMap: Map<string, unknown>;
  deleteSpy: jest.Mock<Promise<void>, [string]>;
  deleteAllSpy: jest.Mock<Promise<{ deletedBlobs: number }>, []>;
  listSpy: jest.Mock<
    AsyncIterable<{ blobs: Array<{ key: string }> }>,
    [{ prefix?: string; paginate: true }]
  >;
}

function createMockBlobStoreClient(pageSize = 2): MockClientHandle {
  const backingMap = new Map<string, unknown>();

  const deleteSpy = jest.fn(async (key: string) => {
    backingMap.delete(key);
  });

  const deleteAllSpy = jest.fn(async () => {
    const deletedBlobs = backingMap.size;
    backingMap.clear();
    return { deletedBlobs };
  });

  const listSpy = jest.fn(
    (options: { prefix?: string; paginate: true }) => {
      const prefix = options.prefix ?? "";
      const matching = [...backingMap.keys()]
        .filter((key) => key.startsWith(prefix))
        .map((key) => ({ key }));

      return {
        async *[Symbol.asyncIterator]() {
          for (let index = 0; index < matching.length; index += pageSize) {
            yield { blobs: matching.slice(index, index + pageSize) };
          }
        },
      };
    },
  );

  const client: NetlifyBlobStoreClient = {
    async get(key: string) {
      return backingMap.has(key) ? backingMap.get(key) : null;
    },
    async setJSON(key: string, data: unknown) {
      backingMap.set(key, structuredClone(data));
      return { modified: true };
    },
    async getMetadata(key: string) {
      return backingMap.has(key) ? { etag: "mock-etag", metadata: {} } : null;
    },
    delete: deleteSpy,
    deleteAll: deleteAllSpy,
    list: listSpy,
  };

  return { client, backingMap, deleteSpy, deleteAllSpy, listSpy };
}

describe("netlifyBlobsStore", () => {
  const originalNetlify = process.env.NETLIFY;
  const originalBlobsContext = process.env.NETLIFY_BLOBS_CONTEXT;

  afterEach(() => {
    jest.clearAllMocks();
    if (originalNetlify === undefined) {
      delete process.env.NETLIFY;
    } else {
      process.env.NETLIFY = originalNetlify;
    }
    if (originalBlobsContext === undefined) {
      delete process.env.NETLIFY_BLOBS_CONTEXT;
    } else {
      process.env.NETLIFY_BLOBS_CONTEXT = originalBlobsContext;
    }
  });

  describe("isNetlifyBlobsEnvironment", () => {
    it("detects Netlify Blobs runtime context and NETLIFY flag", () => {
      expect(isNetlifyBlobsEnvironment({})).toBe(false);
      expect(isNetlifyBlobsEnvironment({ NETLIFY: "false" })).toBe(false);
      expect(isNetlifyBlobsEnvironment({ NETLIFY: "true" })).toBe(true);
      expect(
        isNetlifyBlobsEnvironment({ NETLIFY_BLOBS_CONTEXT: "eyJ..." }),
      ).toBe(true);

      delete process.env.NETLIFY;
      delete process.env.NETLIFY_BLOBS_CONTEXT;
      expect(isNetlifyBlobsEnvironment()).toBe(false);

      process.env.NETLIFY = "true";
      expect(isNetlifyBlobsEnvironment()).toBe(true);
    });
  });

  describe("encodeBlobKey and oversized-key skip", () => {
    it("percent-encodes URL delimiters, spaces, and dots while preserving prefixes", () => {
      const encodedPrefix = encodeBlobKey("mealdb:search:");
      const encodedKey = encodeBlobKey("mealdb:search:pie #1?a/b\\c ..");

      expect(encodedPrefix).toBe("mealdb%3Asearch%3A");
      expect(encodedKey?.startsWith(encodedPrefix as string)).toBe(true);
      expect(encodedKey).not.toMatch(/[#?/\\.\s]/);
    });

    it("returns null for empty keys and keys exceeding MAX_BLOB_KEY_BYTES", () => {
      expect(encodeBlobKey("")).toBeNull();

      const boundaryKey = "a".repeat(MAX_BLOB_KEY_BYTES);
      expect(encodeBlobKey(boundaryKey)).toBe(boundaryKey);

      const oversizedKey = "a".repeat(MAX_BLOB_KEY_BYTES + 1);
      expect(encodeBlobKey(oversizedKey)).toBeNull();
    });

    it("gracefully skips L2 operations when given empty or oversized keys", async () => {
      const { client, backingMap } = createMockBlobStoreClient();
      const getSpy = jest.spyOn(client, "get");
      const setSpy = jest.spyOn(client, "setJSON");
      const metaSpy = jest.spyOn(client, "getMetadata");

      const store = createNetlifyBlobsStore({
        now: () => 1_000,
        getStoreFn: () => client,
      });

      const oversizedKey = "x".repeat(MAX_BLOB_KEY_BYTES + 1);

      await store.set(oversizedKey, { value: "ignored", expiresAt: 60_000 });
      expect(await store.get(oversizedKey)).toBeUndefined();
      expect(await store.delete(oversizedKey)).toBe(false);
      expect(await store.deleteByPrefix("")).toBe(0);
      expect(await store.deleteByPrefix(oversizedKey)).toBe(0);

      expect(backingMap.size).toBe(0);
      expect(getSpy).not.toHaveBeenCalled();
      expect(setSpy).not.toHaveBeenCalled();
      expect(metaSpy).not.toHaveBeenCalled();
    });
  });

  describe("lazy getStore resolution", () => {
    it("defers getStore() until the first cache operation using default and custom store names", async () => {
      const mockDefault = createMockBlobStoreClient();
      const mockCustom = createMockBlobStoreClient();
      mockedGetStore
        .mockReturnValueOnce(
          mockDefault.client as unknown as ReturnType<typeof getStore>,
        )
        .mockReturnValueOnce(
          mockCustom.client as unknown as ReturnType<typeof getStore>,
        )
        .mockReturnValueOnce(
          mockCustom.client as unknown as ReturnType<typeof getStore>,
        );

      const defaultStore = createNetlifyBlobsStore();
      const customStore = createNetlifyBlobsStore({
        storeName: "custom-recipe-store",
      });

      expect(mockedGetStore).not.toHaveBeenCalled();

      await defaultStore.set("mealdb:categories", {
        value: ["Beef"],
        expiresAt: Date.now() + 60_000,
      });
      expect(mockedGetStore).toHaveBeenNthCalledWith(
        1,
        DEFAULT_NETLIFY_BLOBS_STORE_NAME,
      );

      await customStore.set("mealdb:categories", {
        value: ["Beef"],
        expiresAt: Date.now() + 60_000,
      });
      await expect(customStore.get("mealdb:categories")).resolves.toEqual({
        value: ["Beef"],
        expiresAt: expect.any(Number),
      });
      expect(mockedGetStore).toHaveBeenNthCalledWith(2, "custom-recipe-store");
      expect(mockedGetStore).toHaveBeenNthCalledWith(3, "custom-recipe-store");
    });
  });

  describe("CRUD, TTL expiry, prefix deletion, and deleteAll", () => {
    it.each([null, 0, "", false])(
      "persists and retrieves valid envelope values including falsy %p",
      async (falsyValue) => {
        const { client } = createMockBlobStoreClient();
        const store = createNetlifyBlobsStore({
          now: () => 1_000,
          getStoreFn: () => client,
        });

        await store.set("mealdb:falsy", {
          value: falsyValue,
          expiresAt: 10_000,
        });

        expect(await store.get("mealdb:falsy")).toEqual({
          value: falsyValue,
          expiresAt: 10_000,
        });
      },
    );

    it("returns undefined for missing or malformed envelopes", async () => {
      const { client, backingMap } = createMockBlobStoreClient();
      const store = createNetlifyBlobsStore({
        now: () => 1_000,
        getStoreFn: () => client,
      });

      expect(await store.get("missing")).toBeUndefined();

      backingMap.set(encodeBlobKey("bad-string") as string, "not-an-envelope");
      backingMap.set(encodeBlobKey("bad-ttl") as string, {
        value: "ok",
        expiresAt: Number.NaN,
      });
      backingMap.set(encodeBlobKey("missing-value") as string, {
        expiresAt: 5_000,
      });

      expect(await store.get("bad-string")).toBeUndefined();
      expect(await store.get("bad-ttl")).toBeUndefined();
      expect(await store.get("missing-value")).toBeUndefined();
    });

    it("deletes expired entries on read and returns undefined", async () => {
      let currentTime = 1_000;
      const { client, backingMap, deleteSpy } = createMockBlobStoreClient();
      const store = createNetlifyBlobsStore({
        now: () => currentTime,
        getStoreFn: () => client,
      });

      await store.set("mealdb:detail:52772", {
        value: { id: "52772" },
        expiresAt: 2_000,
      });
      expect(await store.get("mealdb:detail:52772")).toEqual({
        value: { id: "52772" },
        expiresAt: 2_000,
      });

      currentTime = 2_000;
      expect(await store.get("mealdb:detail:52772")).toBeUndefined();
      expect(deleteSpy).toHaveBeenCalledTimes(1);
      expect(backingMap.size).toBe(0);
    });

    it("deletes a single entry only when metadata exists", async () => {
      const { client, deleteSpy } = createMockBlobStoreClient();
      const store = createNetlifyBlobsStore({
        now: () => 1_000,
        getStoreFn: () => client,
      });

      expect(await store.delete("mealdb:detail:999")).toBe(false);
      expect(deleteSpy).not.toHaveBeenCalled();

      await store.set("mealdb:detail:52772", {
        value: "Teriyaki Chicken",
        expiresAt: 60_000,
      });
      expect(await store.delete("mealdb:detail:52772")).toBe(true);
      expect(await store.delete("mealdb:detail:52772")).toBe(false);
    });

    it("deletes only matching keys across paginated list responses and clears via deleteAll", async () => {
      const { client, backingMap, listSpy, deleteAllSpy } =
        createMockBlobStoreClient(1);
      const store = createNetlifyBlobsStore({
        now: () => 1_000,
        getStoreFn: () => client,
      });

      await store.set("mealdb:filter:category:beef", {
        value: ["1"],
        expiresAt: 60_000,
      });
      await store.set("mealdb:filter:category:chicken", {
        value: ["2"],
        expiresAt: 60_000,
      });
      await store.set("mealdb:filter:area:italian", {
        value: ["3"],
        expiresAt: 60_000,
      });
      await store.set("mealdb:categories", {
        value: ["Beef"],
        expiresAt: 60_000,
      });

      const removed = await store.deleteByPrefix("mealdb:filter:category:");
      expect(removed).toBe(2);
      expect(listSpy).toHaveBeenCalledWith({
        prefix: encodeBlobKey("mealdb:filter:category:"),
        paginate: true,
      });
      expect(await store.get("mealdb:filter:category:beef")).toBeUndefined();
      expect(await store.get("mealdb:filter:area:italian")).toBeDefined();
      expect(await store.get("mealdb:categories")).toBeDefined();
      expect(backingMap.size).toBe(2);

      const cleared = await store.clear();
      expect(deleteAllSpy).toHaveBeenCalledTimes(1);
      expect(cleared).toBe(2);
      expect(backingMap.size).toBe(0);
    });
  });
});
