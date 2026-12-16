import Redis from "ioredis";
import type { Logger } from "../logger.js";

/**
 * Small cache abstraction over Redis.
 *
 * Correctness rules:
 *  - every operation fails open: if Redis is down the caller loads from the
 *    database, exactly as before;
 *  - values are JSON read models only, never credentials or auth sessions;
 *  - keys are namespaced and deleted by prefix when financial data changes.
 */
export interface CacheAdapter {
  readonly name: string;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  del(keys: string[]): Promise<void>;
  scanDelete(prefix: string): Promise<void>;
  ping(): Promise<boolean>;
  close(): Promise<void>;
}

export type CacheHealth = {
  configured: boolean;
  adapter: string | null;
  reachable: boolean;
  /** Process-lifetime counters for measuring the cache hit rate. */
  metrics: {
    hits: number;
    misses: number;
    errors: number;
    hitRate: number | null;
  };
};

/**
 * Strip any connection URL userinfo from a client error before it is logged.
 * ioredis errors normally contain only host/port, but credentials must never
 * be able to reach the logs through an error message.
 */
export function sanitizeCacheError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/(rediss?:\/\/)[^@\s]+@/gi, "$1[redacted]@");
}

export class MemoryCacheAdapter implements CacheAdapter {
  readonly name = "memory";
  private readonly entries = new Map<
    string,
    { value: string; expiresAt: number }
  >();

  constructor(
    private readonly maxEntries = 1_000,
    private readonly now: () => number = Date.now,
  ) {}

  async get(key: string): Promise<string | null> {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    this.entries.delete(key);
    this.entries.set(key, {
      value,
      expiresAt: this.now() + ttlSeconds * 1_000,
    });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  async del(keys: string[]): Promise<void> {
    for (const key of keys) this.entries.delete(key);
  }

  async scanDelete(prefix: string): Promise<void> {
    for (const key of [...this.entries.keys()]) {
      if (key.startsWith(prefix)) this.entries.delete(key);
    }
  }

  async ping(): Promise<boolean> {
    return true;
  }

  async close(): Promise<void> {
    this.entries.clear();
  }
}

export class RedisCacheAdapter implements CacheAdapter {
  readonly name = "redis";
  private readonly client: Redis;
  private warned = false;

  constructor(url: string, private readonly logger: Logger) {
    this.client = new Redis(url, {
      lazyConnect: true,
      // Never queue commands while disconnected: a cache miss must return
      // immediately instead of delaying a request when Redis is down.
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2_000,
      keepAlive: 10_000,
      connectionName: "shonax-api",
      retryStrategy: (times) => Math.min(times * 250, 5_000),
    });

    this.client.on("error", (error) => {
      if (this.warned) return;
      this.warned = true;
      this.logger.warn(
        { cacheError: sanitizeCacheError(error) },
        "Redis cache unavailable; requests continue against the database",
      );
    });
    this.client.on("ready", () => {
      this.warned = false;
    });

    void this.client.connect().catch(() => undefined);
  }

  async get(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch {
      return null;
    }
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    try {
      await this.client.set(key, value, "EX", Math.max(1, ttlSeconds));
    } catch {
      // Fail open.
    }
  }

  async del(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    try {
      await this.client.del(...keys);
    } catch {
      // Fail open.
    }
  }

  async scanDelete(prefix: string): Promise<void> {
    try {
      let cursor = "0";
      do {
        const [next, keys] = await this.client.scan(
          cursor,
          "MATCH",
          `${prefix}*`,
          "COUNT",
          200,
        );
        cursor = next;
        if (keys.length > 0) await this.client.del(...keys);
      } while (cursor !== "0");
    } catch {
      // Fail open.
    }
  }

  async close(): Promise<void> {
    this.client.disconnect();
  }

  async ping(): Promise<boolean> {
    try {
      return (await this.client.ping()) === "PONG";
    } catch {
      return false;
    }
  }
}

export class CacheService {
  private readonly metrics = { hits: 0, misses: 0, errors: 0 };
  private readonly inflight = new Map<string, Promise<unknown>>();

  constructor(
    private readonly adapter: CacheAdapter | null = null,
    private readonly namespace = "shonax:v1",
  ) {}

  get enabled(): boolean {
    return this.adapter !== null;
  }

  private namespaced(key: string): string {
    return `${this.namespace}:${key}`;
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.adapter) return null;
    try {
      const raw = await this.adapter.get(this.namespaced(key));
      if (raw === null) {
        this.metrics.misses += 1;
        return null;
      }
      this.metrics.hits += 1;
      return JSON.parse(raw) as T;
    } catch {
      this.metrics.errors += 1;
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (!this.adapter) return;
    try {
      await this.adapter.set(
        this.namespaced(key),
        JSON.stringify(value),
        ttlSeconds,
      );
    } catch {
      this.metrics.errors += 1;
    }
  }

  /**
   * Read-through helper. A cache failure always falls back to `load()`, so
   * Redis can never make a request fail.
   *
   * Concurrent misses for the same key share one load: a popular admin
   * summary must not run the same Supabase RPC once per waiting request.
   */
  async getOrLoad<T>(
    key: string,
    ttlSeconds: number,
    load: () => Promise<T>,
  ): Promise<T> {
    if (!this.adapter) return load();

    const cached = await this.get<T>(key);
    if (cached !== null) return cached;

    const existing = this.inflight.get(key);
    if (existing) return existing as Promise<T>;

    const pending = (async () => {
      try {
        const value = await load();
        await this.set(key, value, ttlSeconds);
        return value;
      } finally {
        this.inflight.delete(key);
      }
    })();

    this.inflight.set(key, pending);
    return pending;
  }

  async delete(keys: string[]): Promise<void> {
    if (!this.adapter || keys.length === 0) return;
    await this.adapter.del(keys.map((key) => this.namespaced(key)));
  }

  async deletePrefix(prefix: string): Promise<void> {
    if (!this.adapter) return;
    await this.adapter.scanDelete(this.namespaced(prefix));
  }

  /**
   * Safe connection health for the admin health endpoint. It never returns
   * the connection URL or credentials, only whether an adapter is configured
   * and whether it answers a PING.
   */
  async health(): Promise<CacheHealth> {
    const total = this.metrics.hits + this.metrics.misses;
    const metrics = {
      ...this.metrics,
      hitRate:
        total === 0
          ? null
          : Math.round((this.metrics.hits / total) * 1000) / 1000,
    };

    if (!this.adapter) {
      return {
        configured: false,
        adapter: null,
        reachable: false,
        metrics,
      };
    }
    let reachable = false;
    try {
      reachable = await this.adapter.ping();
    } catch {
      reachable = false;
    }
    return {
      configured: true,
      adapter: this.adapter.name,
      reachable,
      metrics,
    };
  }

  async close(): Promise<void> {
    await this.adapter?.close();
  }
}
