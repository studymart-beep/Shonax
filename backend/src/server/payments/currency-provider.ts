import { ApiError } from "../errors.js";
import type { Logger } from "../logger.js";

/**
 * Provider-neutral exchange-rate adapter.
 *
 * Rates are reference rates published by the provider. They are not live
 * interbank quotes. Swapping providers only requires another implementation of
 * this interface.
 */
export type FxProviderSnapshot = {
  baseCurrency: string;
  rates: Record<string, number>;
  source: string;
  sourceTimestamp: string;
  fetchedAt: string;
  nextUpdateAt: string | null;
};

export interface FxRateProvider {
  readonly name: string;
  fetchRates(baseCurrency: string): Promise<FxProviderSnapshot>;
}

type OpenErApiResponse = {
  result?: unknown;
  base_code?: unknown;
  provider?: unknown;
  time_last_update_unix?: unknown;
  time_next_update_unix?: unknown;
  rates?: unknown;
};

function unixToIso(value: unknown): string | null {
  const seconds = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return new Date(seconds * 1000).toISOString();
}

/**
 * Open ER-API (exchangerate-api.com free endpoint).
 *
 * Chosen because it supports USD-based NGN rates without an API key, exposes
 * the provider publication time and next-update time, and covers all SHONAX
 * display currencies. The free tier publishes a daily reference rate, not a
 * live market feed.
 */
export class OpenErApiRateProvider implements FxRateProvider {
  readonly name = "open-er-api";

  constructor(
    private readonly baseUrl: string,
    private readonly logger: Logger,
  ) {}

  async fetchRates(baseCurrency: string): Promise<FxProviderSnapshot> {
    const base = baseCurrency.trim().toUpperCase();
    const url = `${this.baseUrl.replace(/\/+$/, "")}/latest/${encodeURIComponent(base)}`;

    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(12_000),
      });
    } catch (error) {
      this.logger.error({ err: error }, "Exchange-rate provider request failed");
      throw new ApiError(
        503,
        "fx_unavailable",
        "The exchange-rate provider could not be reached. No foreign-currency quote was created.",
      );
    }

    const body = (await response.json().catch(() => null)) as OpenErApiResponse | null;
    if (!response.ok || !body || body.result !== "success") {
      this.logger.error(
        { status: response.status, result: body?.result },
        "Exchange-rate provider returned an error",
      );
      throw new ApiError(
        503,
        "fx_unavailable",
        "The exchange-rate provider is unavailable. No foreign-currency quote was created.",
      );
    }

    if (String(body.base_code ?? "").toUpperCase() !== base) {
      throw new ApiError(
        503,
        "fx_unavailable",
        "The exchange-rate provider returned rates for a different base currency.",
      );
    }

    if (!body.rates || typeof body.rates !== "object" || Array.isArray(body.rates)) {
      throw new ApiError(
        503,
        "fx_unavailable",
        "The exchange-rate provider returned no usable rates.",
      );
    }

    const rates: Record<string, number> = {};
    for (const [code, raw] of Object.entries(body.rates as Record<string, unknown>)) {
      const value = typeof raw === "number" ? raw : Number(raw);
      if (/^[A-Z]{3}$/.test(code) && Number.isFinite(value) && value > 0) {
        rates[code] = value;
      }
    }

    if (!rates[base]) rates[base] = 1;

    const fetchedAt = new Date().toISOString();
    return {
      baseCurrency: base,
      rates,
      source: this.name,
      sourceTimestamp:
        unixToIso(body.time_last_update_unix) ?? fetchedAt,
      fetchedAt,
      nextUpdateAt: unixToIso(body.time_next_update_unix),
    };
  }
}
