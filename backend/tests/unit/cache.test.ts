import test from "node:test";
import assert from "node:assert/strict";
import Redis from "ioredis";
import {
  CacheService,
  MemoryCacheAdapter,
  sanitizeCacheError,
  type CacheAdapter,
} from "../../src/server/cache/cache.js";
import {
  configureMemoryCacheForTests,
  getCache,
  invalidateAdminCache,
  invalidateAllFinancialCaches,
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
  async ping(): Promise<boolean> {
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

test("a full financial invalidation clears every merchant and admin key", async () => {
  configureMemoryCacheForTests();
  const cache = getCache();

  await cache.set("merchant:a:dashboard:NGN:daily", { total: 1 }, 60);
  await cache.set("merchant:b:payouts:x", [{ id: "2" }], 60);
  await cache.set("admin:payouts:x", [{ id: "3" }], 60);

  await invalidateAllFinancialCaches();

  assert.equal(await cache.get("merchant:a:dashboard:NGN:daily"), null);
  assert.equal(await cache.get("merchant:b:payouts:x"), null);
  assert.equal(await cache.get("admin:payouts:x"), null);

  resetCache();
});

test("cache health reports reachability without configuration details", async () => {
  const healthy = new CacheService(new MemoryCacheAdapter(), "test");
  assert.deepEqual(await healthy.health(), {
    configured: true,
    adapter: "memory",
    reachable: true,
    metrics: { hits: 0, misses: 0, errors: 0, hitRate: null },
  });

  const failing = new CacheService(new FailingAdapter(), "test");
  assert.deepEqual(await failing.health(), {
    configured: true,
    adapter: "failing",
    reachable: false,
    metrics: { hits: 0, misses: 0, errors: 0, hitRate: null },
  });

  const disabled = new CacheService(null, "test");
  assert.deepEqual(await disabled.health(), {
    configured: false,
    adapter: null,
    reachable: false,
    metrics: { hits: 0, misses: 0, errors: 0, hitRate: null },
  });
});

test("cache metrics count hits and misses for the production hit rate", async () => {
  const cache = new CacheService(new MemoryCacheAdapter(), "test");

  await cache.set("key", { value: 1 }, 60);
  await cache.get("key");
  await cache.get("key");
  await cache.get("missing");

  const health = await cache.health();
  assert.equal(health.metrics.hits, 2);
  assert.equal(health.metrics.misses, 1);
  assert.equal(health.metrics.errors, 0);
  assert.equal(health.metrics.hitRate, 0.667);
});

test("concurrent misses for one key run the loader once", async () => {
  const cache = new CacheService(new MemoryCacheAdapter(), "test");
  let loads = 0;
  let release!: (value: string) => void;
  const gate = new Promise<string>((resolve) => {
    release = resolve;
  });

  const load = async () => {
    loads += 1;
    return gate;
  };

  const first = cache.getOrLoad("shared", 60, load);
  const second = cache.getOrLoad("shared", 60, load);
  release("value");

  assert.equal(await first, "value");
  assert.equal(await second, "value");
  assert.equal(loads, 1);
});

test("cache errors are sanitized before they can be logged", () => {
  assert.equal(
    sanitizeCacheError(
      new Error("connect ECONNREFUSED redis://default:supersecret@cache:6379"),
    ),
    "connect ECONNREFUSED redis://[redacted]@cache:6379",
  );
  assert.equal(
    sanitizeCacheError(new Error("WRONGPASS invalid username-password pair")),
    "WRONGPASS invalid username-password pair",
  );
});

test("ioredis parses Upstash URLs and enables TLS only for rediss://", () => {
  const tls = new Redis("rediss://default:password@example.upstash.io:6379", {
    lazyConnect: true,
  });
  assert.equal(tls.options.host, "example.upstash.io");
  assert.equal(tls.options.port, 6379);
  assert.ok(tls.options.tls, "rediss:// must enable TLS");
  tls.disconnect();

  const plain = new Redis("redis://example.upstash.io:6379", {
    lazyConnect: true,
  });
  assert.equal(plain.options.tls, undefined);
  plain.disconnect();
});
