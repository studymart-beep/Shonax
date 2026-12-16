import type { Logger } from "../logger.js";
import { CacheService, MemoryCacheAdapter, RedisCacheAdapter } from "./cache.js";

/**
 * Process-wide cache. It starts disabled: without REDIS_URL nothing is cached
 * and every request reads the database exactly as before.
 */
let instance = new CacheService();

export function getCache(): CacheService {
  return instance;
}

export function configureCache(options: {
  enabled: boolean;
  redisUrl: string | null;
  namespace: string;
  logger: Logger;
}): CacheService {
  if (!options.enabled || !options.redisUrl) {
    instance = new CacheService();
    return instance;
  }

  instance = new CacheService(
    new RedisCacheAdapter(options.redisUrl, options.logger),
    options.namespace,
  );
  return instance;
}

/** Test-only: a real CacheService backed by an in-process adapter. */
export function configureMemoryCacheForTests(
  namespace = "shonax-test",
): CacheService {
  instance = new CacheService(new MemoryCacheAdapter(), namespace);
  return instance;
}

/** Test-only: return to the disabled default. */
export function resetCache(): void {
  instance = new CacheService();
}

/**
 * Everything cached for one merchant (dashboard, links, payment history,
 * payouts). Called after any financial or link write for that owner.
 */
export async function invalidateMerchantCache(ownerId: string): Promise<void> {
  await getCache().deletePrefix(`merchant:${ownerId}:`);
}

/** Platform-wide admin read models (overview, finance, payouts, links). */
export async function invalidateAdminCache(): Promise<void> {
  await getCache().deletePrefix("admin:");
}

/** Invalidate both scopes after a payment/payout/refund/dispute change. */
export async function invalidateFinancialCaches(
  ownerId?: string | null,
): Promise<void> {
  const tasks: Promise<void>[] = [invalidateAdminCache()];
  if (ownerId) tasks.push(invalidateMerchantCache(ownerId));
  await Promise.all(tasks);
}

/**
 * Invalidate every merchant scope plus admin summaries. Used by rare admin
 * actions that change a record whose owner is not in hand (for example a
 * dispute status update), so no merchant keeps a stale financial balance.
 */
export async function invalidateAllFinancialCaches(): Promise<void> {
  await Promise.all([
    getCache().deletePrefix("admin:"),
    getCache().deletePrefix("merchant:"),
  ]);
}
