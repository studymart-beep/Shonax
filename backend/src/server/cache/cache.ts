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
  close(): Promise<void>;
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
      retryStrategy: (times) => Math.min(times * 250, 5_000),
    });

    this.client.on("error", (error) => {
      if (this.warned) return;
      this.warned = true;
      this.logger.warn(
        { err: error },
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
}

export class CacheService {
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
      if (raw === null) return null;
      return JSON.parse(raw) as T;
    } catch {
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
      // Fail open.
    }
  }

  /**
   * Read-through helper. A cache failure always falls back to `load()`, so
   * Redis can never make a request fail.
   */
  async getOrLoad<T>(
    key: string,
    ttlSeconds: number,
    load: () => Promise<T>,
  ): Promise<T> {
    if (!this.adapter) return load();
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;
    const value = await load();
    await this.set(key, value, ttlSeconds);
    return value;
  }

  async delete(keys: string[]): Promise<void> {
    if (!this.adapter || keys.length === 0) return;
    await this.adapter.del(keys.map((key) => this.namespaced(key)));
  }

  async deletePrefix(prefix: string): Promise<void> {
    if (!this.adapter) return;
    await this.adapter.scanDelete(this.namespaced(prefix));
  }

  async close(): Promise<void> {
    await this.adapter?.close();
  }
}
