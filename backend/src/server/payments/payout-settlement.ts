import type { Payout, PayoutAccount } from "../../contracts/index.js";
import { invalidateFinancialCaches } from "../cache/index.js";
import type { Logger } from "../logger.js";
import type {
  AuditInput,
  CreateAdminNotificationInput,
  MarkPayoutSettledInput,
  MarkPayoutSettledResult,
  PendingPayoutRecord,
} from "../data/types.js";
import type {
  PaymentProvider,
  ProviderSettlement,
  ProviderSettlementTransaction,
} from "./provider.js";

/**
 * Settlement tracking only reads Paystack's settlement records and updates
 * the existing payout ledger. It never creates transfers, withdrawals or
 * payout operations, and never changes the merchant/platform split.
 */

/** Store capabilities the settlement reconciler needs. */
export interface PayoutSettlementStore {
  listPendingPayouts(options: {
    limit: number;
    ownerId?: string;
    createdAfterIso?: string;
  }): Promise<PendingPayoutRecord[]>;
  getPayoutAccount(
    ownerId: string,
  ): Promise<{ hasAccount: boolean; payout: PayoutAccount | null }>;
  getPayoutByOwnerReference(
    ownerId: string,
    reference: string,
  ): Promise<Payout | null>;
  markPayoutSettled(
    input: MarkPayoutSettledInput,
  ): Promise<MarkPayoutSettledResult>;
  getProfile(ownerId: string): Promise<{ fullName: string } | null>;
  audit(input: AuditInput): Promise<void>;
  createAdminNotification(
    input: CreateAdminNotificationInput,
  ): Promise<{ id: string; created: boolean }>;
}

/** The merchant notification surface used for a confirmed settlement. */
export interface PayoutSettlementNotifier {
  accountEvent(
    ownerId: string,
    input: {
      category: "account_update" | "payout_account";
      title: string;
      body: string;
      dedupeKey: string;
      metadata?: Record<string, unknown>;
    },
  ): Promise<void>;
}

export type PayoutSettlementProvider = Pick<
  PaymentProvider,
  "name" | "listSettlements" | "listSettlementTransactions"
>;

export type PayoutSettlementOptions = {
  now?: () => Date;
  /** Safety cap for settlement-transaction pagination. */
  maxTransactionPages?: number;
};

export type PayoutSettlementRun = {
  merchants: number;
  settlements: number;
  settled: number;
  alreadySettled: number;
  skipped: number;
  errors: number;
};

function emptyRun(): PayoutSettlementRun {
  return {
    merchants: 0,
    settlements: 0,
    settled: 0,
    alreadySettled: 0,
    skipped: 0,
    errors: 0,
  };
}

function mergeRun(target: PayoutSettlementRun, source: PayoutSettlementRun) {
  target.merchants += source.merchants;
  target.settlements += source.settlements;
  target.settled += source.settled;
  target.alreadySettled += source.alreadySettled;
  target.skipped += source.skipped;
  target.errors += source.errors;
}

function minorExponent(currency: string): number {
  try {
    return (
      new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: currency.toUpperCase(),
      }).resolvedOptions().maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

/** Exact minor-unit amount for the merchant notification, never estimated. */
export function formatPayoutAmount(
  amountMinor: number,
  currency: string,
): string {
  const code = currency.toUpperCase();
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: code,
    }).format(amountMinor / 10 ** minorExponent(code));
  } catch {
    return `${code} ${(amountMinor / 100).toFixed(2)}`;
  }
}

export class PayoutSettlementService {
  constructor(
    private readonly store: PayoutSettlementStore,
    private readonly provider: PayoutSettlementProvider,
    private readonly notifications: PayoutSettlementNotifier | null,
    private readonly logger: Logger,
    private readonly options: PayoutSettlementOptions = {},
  ) {}

  private now(): Date {
    return this.options.now ? this.options.now() : new Date();
  }

  /** Reconcile a bounded batch of merchants that have pending payouts. */
  async reconcile(limit = 20): Promise<PayoutSettlementRun> {
    const run = emptyRun();
    if (
      !this.provider.listSettlements ||
      !this.provider.listSettlementTransactions
    ) {
      this.logger.warn(
        { provider: this.provider.name },
        "Settlement reconciliation is not supported by the payment provider",
      );
      return run;
    }

    const pending = await this.store.listPendingPayouts({ limit });
    const ownerIds = [...new Set(pending.map((row) => row.ownerId))];

    for (const ownerId of ownerIds) {
      try {
        mergeRun(run, await this.reconcileMerchant(ownerId));
      } catch (error) {
        run.errors += 1;
        this.logger.warn(
          { err: error, ownerId },
          "Payout settlement reconciliation failed for merchant",
        );
      }
    }

    return run;
  }

  /** Reconcile one merchant, used by the admin trigger. */
  async reconcileMerchant(ownerId: string): Promise<PayoutSettlementRun> {
    const run = emptyRun();
    const listSettlements = this.provider.listSettlements;
    const listSettlementTransactions =
      this.provider.listSettlementTransactions;
    if (!listSettlements || !listSettlementTransactions) {
      return run;
    }

    const pending = await this.store.listPendingPayouts({
      limit: 100,
      ownerId,
    });
    if (pending.length === 0) return run;
    run.merchants = 1;

    const account = await this.store.getPayoutAccount(ownerId);
    const subaccountCode = account.payout?.subaccountCode?.trim();
    if (!account.hasAccount || !subaccountCode) {
      this.logger.warn(
        { ownerId },
        "Payout settlement skipped because the merchant has no usable subaccount",
      );
      return run;
    }

    const earliest = Math.min(
      ...pending.map((row) => Date.parse(row.createdAt)).filter(Number.isFinite),
    );
    const threeYearsAgo = this.now().getTime() - 3 * 365 * 24 * 60 * 60 * 1000;
    const from = new Date(
      Math.max(
        Number.isFinite(earliest) ? earliest - 24 * 60 * 60 * 1000 : threeYearsAgo,
        threeYearsAgo,
      ),
    );

    const settlements = await listSettlements({
      subaccountCode,
      status: "success",
      from: from.toISOString(),
      to: this.now().toISOString(),
      perPage: 50,
    });

    if (!settlements.success) {
      run.errors += 1;
      this.logger.warn(
        { ownerId, error: settlements.error },
        "Settlement list could not be loaded; payouts stay pending",
      );
      return run;
    }

    const maxTransactionPages = this.options.maxTransactionPages ?? 20;
    const seen = new Set<string>();

    for (const settlement of settlements.settlements ?? []) {
      if (settlement.status !== "success") continue;
      if (seen.has(settlement.id)) continue;
      seen.add(settlement.id);
      run.settlements += 1;

      const first = await listSettlementTransactions(settlement.id, {
        perPage: 100,
        page: 1,
      });
      if (!first.success) {
        run.errors += 1;
        continue;
      }

      const pages = Math.min(first.pageCount ?? 1, maxTransactionPages);
      for (let page = 1; page <= pages; page += 1) {
        const transactions =
          page === 1
            ? first
            : await listSettlementTransactions(settlement.id, {
                perPage: 100,
                page,
              });
        if (!transactions.success) {
          run.errors += 1;
          break;
        }

        for (const transaction of transactions.transactions ?? []) {
          await this.applySettlement(ownerId, settlement, transaction, run);
        }
      }
    }

    return run;
  }

  private async applySettlement(
    ownerId: string,
    settlement: ProviderSettlement,
    transaction: ProviderSettlementTransaction,
    run: PayoutSettlementRun,
  ): Promise<void> {
    if (transaction.status !== "success") return;

    const payout = await this.store.getPayoutByOwnerReference(
      ownerId,
      `po_${transaction.reference}`,
    );
    if (!payout) return; // Not a payout created by SHONAX for this merchant.

    if (payout.currency.toUpperCase() !== transaction.currency.toUpperCase()) {
      run.skipped += 1;
      this.logger.warn(
        {
          ownerId,
          payoutId: payout.id,
          payoutCurrency: payout.currency,
          settlementCurrency: transaction.currency,
        },
        "Settlement currency did not match the payout; payout left unchanged",
      );
      return;
    }

    const settledAt =
      settlement.settlementDate ??
      settlement.updatedAt ??
      this.now().toISOString();

    const marked = await this.store.markPayoutSettled({
      payoutId: payout.id,
      settlementId: settlement.id,
      settlementReference: String(settlement.id),
      settlementTransactionId: transaction.id || transaction.reference,
      settledAt,
      settlementAmountMinor: transaction.amountMinor,
      settlementCurrency: transaction.currency,
      paymentReference: transaction.reference,
    });

    if (marked.outcome === "skipped") {
      run.skipped += 1;
      return;
    }

    if (marked.outcome === "already_settled") {
      run.alreadySettled += 1;
    } else {
      run.settled += 1;
      // Dashboard totals and payout lists are cached per merchant; a newly
      // settled row must not stay hidden behind a stale summary.
      try {
        await invalidateFinancialCaches(ownerId);
      } catch (error) {
        this.logger.warn(
          { err: error, ownerId },
          "Payout settlement cache invalidation failed",
        );
      }
    }

    const settledPayout = marked.payout;
    if (!settledPayout) return;

    // The notification store deduplicates by key, so retries after a partial
    // failure cannot create a second message.
    await this.notifyMerchant(ownerId, settledPayout, settlement, transaction);

    if (marked.outcome === "updated") {
      await this.recordAdminActivity(
        ownerId,
        settledPayout,
        settlement,
        transaction,
        settledAt,
      );
    }
  }

  private async notifyMerchant(
    ownerId: string,
    payout: Payout,
    settlement: ProviderSettlement,
    transaction: ProviderSettlementTransaction,
  ): Promise<void> {
    if (!this.notifications) return;

    try {
      await this.notifications.accountEvent(ownerId, {
        category: "payout_account",
        title: "Payout Successful",
        body: `Your payout of ${formatPayoutAmount(payout.amountMinor, payout.currency)} has been successfully settled.`,
        dedupeKey: `payout-settled:${payout.id}`,
        metadata: {
          payoutId: payout.id,
          paymentReference: transaction.reference,
          settlementId: settlement.id,
          settlementReference: String(settlement.id),
          settledAt:
            settlement.settlementDate ??
            settlement.updatedAt ??
            this.now().toISOString(),
          amountMinor: payout.amountMinor,
          currency: payout.currency,
        },
      });
    } catch (error) {
      this.logger.warn(
        { err: error, ownerId, payoutId: payout.id },
        "Payout settlement notification could not be created",
      );
    }
  }

  /**
   * Admin notification plus the Activity log entry. The notification is a
   * separate, deduplicated record surfaced by the admin console's bell; the
   * audit entry stays as the permanent trail.
   */
  private async recordAdminActivity(
    ownerId: string,
    payout: Payout,
    settlement: ProviderSettlement,
    transaction: ProviderSettlementTransaction,
    settledAt: string,
  ): Promise<void> {
    let merchantName: string | null = null;
    try {
      merchantName = (await this.store.getProfile(ownerId))?.fullName ?? null;
    } catch {
      merchantName = null;
    }

    try {
      await this.store.createAdminNotification({
        category: "payout",
        title: "Payout settled",
        body: `${merchantName ?? "A merchant"} received ${formatPayoutAmount(payout.amountMinor, payout.currency)}.`,
        dedupeKey: `admin:payout-settled:${payout.id}`,
        metadata: {
          merchantId: ownerId,
          merchantName,
          amountMinor: payout.amountMinor,
          currency: payout.currency,
          paymentReference: transaction.reference,
          settlementId: settlement.id,
          settlementReference: String(settlement.id),
          settlementTransactionId: transaction.id,
          settlementDate: settledAt,
          status: "paid",
        },
      });
    } catch (error) {
      this.logger.warn(
        { err: error, ownerId, payoutId: payout.id },
        "Admin payout notification could not be created",
      );
    }

    try {
      await this.store.audit({
        actorId: null,
        actorRole: "system",
        action: "payout.settlement.confirmed",
        resourceType: "payout",
        resourceId: payout.id,
        metadata: {
          merchantId: ownerId,
          merchantName,
          amountMinor: payout.amountMinor,
          currency: payout.currency,
          paymentReference: transaction.reference,
          settlementId: settlement.id,
          settlementReference: String(settlement.id),
          settlementTransactionId: transaction.id,
          settlementDate: settledAt,
          status: "paid",
        },
        ipAddress: null,
        userAgent: null,
      });
    } catch (error) {
      this.logger.warn(
        { err: error, ownerId, payoutId: payout.id },
        "Payout settlement activity could not be recorded",
      );
    }
  }
}
