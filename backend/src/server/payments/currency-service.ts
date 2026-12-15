import type {
  CurrencyCatalog,
  CurrencyTotal,
  FxQuote,
  PaymentLink,
  SupportedCurrency,
} from "../../contracts/index.js";
import type { AppConfig } from "../config.js";
import type { DataStore, FxQuoteRecord } from "../data/types.js";
import { ApiError } from "../errors.js";
import type { Logger } from "../logger.js";
import type { FxProviderSnapshot, FxRateProvider } from "./currency-provider.js";
import { grossUpForProcessingFee } from "./processing-fee.js";

export const SUPPORTED_CURRENCIES: ReadonlyArray<Omit<SupportedCurrency, "checkoutEnabled" | "minimumMinor">> = [
  { code: "USD", name: "United States Dollar", symbol: "$", minorUnit: 2 },
  { code: "NGN", name: "Nigerian Naira", symbol: "₦", minorUnit: 2 },
  { code: "GBP", name: "British Pound", symbol: "£", minorUnit: 2 },
  { code: "EUR", name: "Euro", symbol: "€", minorUnit: 2 },
  { code: "GHS", name: "Ghanaian Cedi", symbol: "₵", minorUnit: 2 },
  { code: "KES", name: "Kenyan Shilling", symbol: "KSh", minorUnit: 2 },
  { code: "ZAR", name: "South African Rand", symbol: "R", minorUnit: 2 },
  { code: "CAD", name: "Canadian Dollar", symbol: "CA$", minorUnit: 2 },
  { code: "AUD", name: "Australian Dollar", symbol: "A$", minorUnit: 2 },
];

export const PAYSTACK_MINIMUMS_MINOR: Readonly<Record<string, number>> = {
  NGN: 5_000,
  USD: 200,
  GHS: 10,
  ZAR: 100,
  KES: 300,
};

export function isSupportedCurrency(code: string): boolean {
  return SUPPORTED_CURRENCIES.some((currency) => currency.code === code.toUpperCase());
}

export function supportedCurrencyMetadata(code: string) {
  return SUPPORTED_CURRENCIES.find((currency) => currency.code === code.toUpperCase()) ?? null;
}

/** Minor-unit exponent for a supported currency (all currently use 2). */
export function currencyMinorUnit(code: string): number {
  return supportedCurrencyMetadata(code)?.minorUnit ?? 2;
}

/** Convert a major amount to integer minor units using half-up rounding. */
export function majorToMinorAmount(amount: number, currency: string): number {
  return Math.round(amount * 10 ** currencyMinorUnit(currency));
}

type CacheEntry = {
  snapshot: FxProviderSnapshot;
  cachedAt: number;
};

export class CurrencyService {
  private cache: CacheEntry | null = null;

  constructor(
    private readonly config: AppConfig,
    private readonly provider: FxRateProvider,
    private readonly store: DataStore | null,
    private readonly logger: Logger,
    private readonly now: () => number = Date.now,
  ) {}

  isPaystackSupported(currency: string): boolean {
    return this.config.payments.paystack.enabledCurrencies.includes(
      currency.toUpperCase(),
    );
  }

  paystackMinimumMinor(currency: string): number | null {
    const code = currency.toUpperCase();
    if (!this.isPaystackSupported(code)) return null;
    return PAYSTACK_MINIMUMS_MINOR[code] ?? null;
  }

  private isStale(snapshot: FxProviderSnapshot): boolean {
    const timestamp = new Date(snapshot.sourceTimestamp).getTime();
    if (!Number.isFinite(timestamp)) return true;
    return this.now() - timestamp > this.config.fx.staleAfterMinutes * 60_000;
  }

  private async loadStoredSnapshot(): Promise<FxProviderSnapshot | null> {
    if (!this.store) return null;
    try {
      const stored = await this.store.getLatestExchangeRateSnapshot(
        this.provider.name,
        "USD",
      );
      if (!stored) return null;
      return {
        baseCurrency: stored.baseCurrency,
        rates: stored.rates,
        source: stored.provider,
        sourceTimestamp: stored.sourceTimestamp,
        fetchedAt: stored.fetchedAt,
        nextUpdateAt: stored.nextUpdateAt,
      };
    } catch (error) {
      this.logger.warn({ err: error }, "Stored exchange rates could not be read");
      return null;
    }
  }

  async getSnapshot(refresh = false): Promise<FxProviderSnapshot> {
    if (
      !refresh &&
      this.cache &&
      this.now() - this.cache.cachedAt <= this.config.fx.cacheTtlMinutes * 60_000
    ) {
      return this.cache.snapshot;
    }

    try {
      const snapshot = await this.provider.fetchRates("USD");
      this.cache = { snapshot, cachedAt: this.now() };

      if (this.store) {
        try {
          await this.store.saveExchangeRateSnapshot({
            provider: snapshot.source,
            baseCurrency: snapshot.baseCurrency,
            rates: snapshot.rates,
            sourceTimestamp: snapshot.sourceTimestamp,
            nextUpdateAt: snapshot.nextUpdateAt,
            fetchedAt: snapshot.fetchedAt,
          });
        } catch (error) {
          this.logger.warn({ err: error }, "Exchange-rate snapshot could not be stored");
        }
      }

      return snapshot;
    } catch (error) {
      if (this.cache) {
        this.logger.warn({ err: error }, "Using cached exchange rates after provider failure");
        return this.cache.snapshot;
      }

      const stored = await this.loadStoredSnapshot();
      if (stored) {
        this.cache = { snapshot: stored, cachedAt: this.now() };
        return stored;
      }

      throw error;
    }
  }

  async getCatalog(refresh = false): Promise<CurrencyCatalog> {
    const snapshot = await this.getSnapshot(refresh);
    const stale = this.isStale(snapshot);
    const rates: Record<string, number> = {};

    for (const currency of SUPPORTED_CURRENCIES) {
      const rate = snapshot.rates[currency.code];
      if (currency.code === snapshot.baseCurrency) {
        rates[currency.code] = 1;
      } else if (typeof rate === "number" && Number.isFinite(rate) && rate > 0) {
        rates[currency.code] = rate;
      }
    }

    return {
      baseCurrency: snapshot.baseCurrency,
      rates,
      source: snapshot.source,
      sourceTimestamp: snapshot.sourceTimestamp,
      fetchedAt: snapshot.fetchedAt,
      nextUpdateAt: snapshot.nextUpdateAt,
      stale,
      staleAfterMinutes: this.config.fx.staleAfterMinutes,
      currencies: SUPPORTED_CURRENCIES.map((currency) => ({
        ...currency,
        checkoutEnabled: this.isPaystackSupported(currency.code),
        minimumMinor: this.paystackMinimumMinor(currency.code),
      })),
      defaultCurrency: "USD",
      quoteTtlSeconds: this.config.fx.quoteTtlSeconds,
      markupBps: this.config.fx.markupBps,
      note:
        "Reference exchange rates, normally refreshed once per day by the provider. They are not live interbank market rates.",
    };
  }

  /** Cross-rate conversion with configurable (default zero) markup. */
  convert(
    amountMinor: number,
    fromCurrency: string,
    toCurrency: string,
    rates: Record<string, number>,
  ): { rate: number; amountMinor: number } {
    const from = fromCurrency.toUpperCase();
    const to = toCurrency.toUpperCase();

    if (from === to) {
      return { rate: 1, amountMinor };
    }

    const fromRate = rates[from];
    const toRate = rates[to];
    if (
      !fromRate ||
      !toRate ||
      !Number.isFinite(fromRate) ||
      !Number.isFinite(toRate) ||
      fromRate <= 0 ||
      toRate <= 0
    ) {
      throw new ApiError(
        400,
        "currency_unsupported",
        `No exchange rate is available for ${from} to ${to}.`,
      );
    }

    const crossRate = toRate / fromRate;
    const rate = crossRate * (1 + this.config.fx.markupBps / 10_000);
    const exponentDelta = currencyMinorUnit(to) - currencyMinorUnit(from);
    const converted = Math.round(amountMinor * rate * 10 ** exponentDelta);

    return { rate, amountMinor: converted };
  }

  private assertPaystackCurrency(currency: string): void {
    if (!this.isPaystackSupported(currency)) {
      throw new ApiError(
        400,
        "currency_unsupported",
        `${currency} is not available for payment right now. Choose one of: ${this.config.payments.paystack.enabledCurrencies.join(", ")}.`,
        {
          requestedCurrency: currency,
          enabledCurrencies: this.config.payments.paystack.enabledCurrencies,
        },
      );
    }
  }

  private assertMinimum(amountMinor: number, currency: string): void {
    const minimum = this.paystackMinimumMinor(currency);
    if (minimum !== null && amountMinor < minimum) {
      throw new ApiError(
        400,
        "amount_below_minimum",
        `The amount is below the minimum for ${currency}. Please choose a different currency or amount.`,
        { currency, minimumMinor: minimum, amountMinor },
      );
    }
  }

  /**
   * Estimated customer-paid fee for a quote, for display only. Paystack adds
   * the real fee at checkout when the account's pass-fee setting is enabled;
   * SHONAX never adds it to the amount it initializes. Null when the setting
   * is off or the charge currency has no documented schedule.
   */
  private processingFeeFor(
    amountMinor: number,
    currency: string,
  ): { feeMinor: number; totalMinor: number } | null {
    if (
      !this.config.payments.paystack.feePassThrough ||
      this.config.payments.provider !== "paystack"
    ) {
      return null;
    }
    const schedule =
      this.config.payments.paystack.feeSchedule[currency.toUpperCase()];
    if (!schedule) return null;
    const gross = grossUpForProcessingFee(amountMinor, schedule);
    return { feeMinor: gross.feeMinor, totalMinor: gross.chargedMinor };
  }

  private toPublicQuote(record: FxQuoteRecord): FxQuote {
    const processing = this.processingFeeFor(
      record.convertedAmountMinor,
      record.currency,
    );

    return {
      estimatedProcessingFeeMinor: processing?.feeMinor ?? null,
      estimatedTotalMinor: processing?.totalMinor ?? null,
      id: record.id,
      paymentLinkId: record.paymentLinkId,
      baseCurrency: record.baseCurrency,
      baseAmountMinor: record.baseAmountMinor,
      currency: record.currency,
      rate: record.rate,
      markupBps: record.markupBps,
      convertedAmountMinor: record.convertedAmountMinor,
      source: record.source,
      sourceTimestamp: record.sourceTimestamp,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      minimumMinor: this.paystackMinimumMinor(record.currency),
    };
  }

  async createQuote(
    ownerId: string,
    link: PaymentLink,
    targetCurrency: string,
  ): Promise<FxQuote> {
    if (!this.store) {
      throw ApiError.databaseUnavailable(
        "We couldn't prepare your payment right now. Please try again later.",
      );
    }

    if (link.status !== "active") {
      throw ApiError.conflict(
        link.status === "expired"
          ? "This payment link has expired and cannot create a new quote."
          : "This payment link is disabled and cannot create a new quote.",
      );
    }

    if (link.expiresAt && new Date(link.expiresAt).getTime() <= this.now()) {
      throw ApiError.conflict("This payment link has expired.");
    }

    const target = targetCurrency.toUpperCase();
    this.assertPaystackCurrency(target);

    let snapshot: FxProviderSnapshot;
    let rate: number;
    let convertedAmountMinor: number;

    if (target === link.currency) {
      snapshot = {
        baseCurrency: link.currency,
        rates: { [link.currency]: 1 },
        source: "identity",
        sourceTimestamp: new Date(this.now()).toISOString(),
        fetchedAt: new Date(this.now()).toISOString(),
        nextUpdateAt: null,
      };
      rate = 1;
      convertedAmountMinor = link.amountMinor;
    } else {
      snapshot = await this.getSnapshot(false);
      if (this.isStale(snapshot)) {
        throw new ApiError(
          503,
          "fx_rate_stale",
          "The available exchange rate is stale, so a locked quote cannot be created. Please try again after rates refresh.",
          {
            source: snapshot.source,
            sourceTimestamp: snapshot.sourceTimestamp,
            staleAfterMinutes: this.config.fx.staleAfterMinutes,
          },
        );
      }
      const converted = this.convert(
        link.amountMinor,
        link.currency,
        target,
        snapshot.rates,
      );
      rate = converted.rate;
      convertedAmountMinor = converted.amountMinor;
    }

    this.assertMinimum(convertedAmountMinor, target);

    const created = await this.store.createFxQuote({
      ownerId,
      paymentLinkId: link.id,
      baseCurrency: link.currency,
      baseAmountMinor: link.amountMinor,
      quoteCurrency: target,
      rate,
      markupBps: this.config.fx.markupBps,
      convertedAmountMinor,
      source: snapshot.source,
      sourceTimestamp: snapshot.sourceTimestamp,
      expiresAt: new Date(
        this.now() + this.config.fx.quoteTtlSeconds * 1_000,
      ).toISOString(),
    });

    return this.toPublicQuote(created);
  }

  async getQuote(id: string): Promise<FxQuoteRecord | null> {
    if (!this.store) return null;
    return this.store.getFxQuote(id);
  }

  async validateQuoteForCheckout(
    quoteId: string,
    link: PaymentLink,
  ): Promise<FxQuoteRecord> {
    const quote = await this.getQuote(quoteId);
    if (!quote) {
      throw new ApiError(400, "fx_quote_invalid", "The FX quote could not be found.");
    }

    if (quote.paymentLinkId !== link.id) {
      throw new ApiError(
        400,
        "fx_quote_invalid",
        "The FX quote does not belong to this payment link.",
      );
    }

    if (
      quote.baseCurrency !== link.currency ||
      quote.baseAmountMinor !== link.amountMinor
    ) {
      throw new ApiError(
        409,
        "fx_quote_invalid",
        "The payment link amount changed after this quote was created. Refresh the amount and confirm again.",
      );
    }

    if (new Date(quote.expiresAt).getTime() <= this.now()) {
      throw new ApiError(
        409,
        "fx_quote_expired",
        "This FX quote expired. Refresh the converted amount and confirm again.",
      );
    }

    this.assertPaystackCurrency(quote.currency);
    this.assertMinimum(quote.convertedAmountMinor, quote.currency);

    return quote;
  }

  totalsByCurrency(
    amounts: Array<{ currency: string; amountMinor: number }>,
  ): CurrencyTotal[] {
    const totals = new Map<string, CurrencyTotal>();
    for (const item of amounts) {
      const current = totals.get(item.currency) ?? {
        currency: item.currency,
        amountMinor: 0,
        count: 0,
      };
      current.amountMinor += item.amountMinor;
      current.count += 1;
      totals.set(item.currency, current);
    }
    return [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency));
  }
}
