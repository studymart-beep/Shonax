import test from "node:test";
import assert from "node:assert/strict";
import {
  CacheService,
  MemoryCacheAdapter,
  type CacheAdapter,
} from "../../src/server/cache/cache.js";
import {
  configureMemoryCacheForTests,
  getCache,
  invalidateAdminCache,
  invalidateMerchantCache,
  resetCache,
} from "../../src/server/cache/index.js";

class FailingAdapter implements CacheAdapter {
  readonly name = "failing";
  async get(): Promise<string | null> {
    throw new Error("redis down");
  }
  async set(): Promise<void> {
    throw new Error("redis down");
  }
  async del(): Promise<void> {
    throw new Error("redis down");
  }
  async scanDelete(): Promise<void> {
    throw new Error("redis down");
  }
  async close(): Promise<void> {}
}

test("getOrLoad caches a value until its TTL expires", async () => {
  let now = 1_000;
  const cache = new CacheService(
    new MemoryCacheAdapter(100, () => now),
    "test",
  );
  let loads = 0;
  const load = async () => {
    loads += 1;
    return { value: loads };
  };

  assert.deepEqual(await cache.getOrLoad("key", 60, load), { value: 1 });
  assert.deepEqual(await cache.getOrLoad("key", 60, load), { value: 1 });
  assert.equal(loads, 1);

  now += 61_000;
  assert.deepEqual(await cache.getOrLoad("key", 60, load), { value: 2 });
  assert.equal(loads, 2);
});

test("a failed cache never fails the request", async () => {
  const cache = new CacheService(new FailingAdapter(), "test");
  let loads = 0;
  const value = await cache.getOrLoad("key", 60, async () => {
    loads += 1;
    return "from-database";
  });

  assert.equal(value, "from-database");
  assert.equal(loads, 1);
  assert.equal(await cache.get("key"), null);
});

test("without an adapter the cache is a pass-through", async () => {
  const cache = new CacheService(null, "test");
  let loads = 0;
  const load = async () => {
    loads += 1;
    return loads;
  };

  await cache.getOrLoad("key", 60, load);
  await cache.getOrLoad("key", 60, load);
  assert.equal(loads, 2);
});

test("merchant invalidation clears only that merchant's keys", async () => {
  configureMemoryCacheForTests();
  const cache = getCache();

  await cache.set("merchant:a:dashboard:NGN:daily", { total: 1 }, 60);
  await cache.set("merchant:a:links:fingerprint", [{ id: "1" }], 60);
  await cache.set("merchant:b:links:fingerprint", [{ id: "2" }], 60);
  await cache.set("admin:overview:NGN", { users: 2 }, 60);

  await invalidateMerchantCache("a");

  assert.equal(await cache.get("merchant:a:dashboard:NGN:daily"), null);
  assert.equal(await cache.get("merchant:a:links:fingerprint"), null);
  assert.deepEqual(await cache.get("merchant:b:links:fingerprint"), [{ id: "2" }]);
  assert.deepEqual(await cache.get("admin:overview:NGN"), { users: 2 });

  await invalidateAdminCache();
  assert.equal(await cache.get("admin:overview:NGN"), null);

  resetCache();
});
