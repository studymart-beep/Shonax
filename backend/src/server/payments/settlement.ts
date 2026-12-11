import type { ReportSummary } from "../../contracts/index.js";
import type { DataStore } from "../data/types.js";
import type { PaymentProvider } from "./provider.js";
import type { StoredPayment } from "../data/types.js";

export type SettlementPreview = {
  grossMinor: number;
  commissionMinor: number;
  netMinor: number;
  currency: string;
  from: string;
  to: string;
  successfulCount: number;
};

export interface SettlementService {
  preview(ownerId: string, from: string, to: string, currency: string): Promise<SettlementPreview>;
}

export class DataStoreSettlementService implements SettlementService {
  constructor(private readonly store: DataStore) {}

  async preview(
    ownerId: string,
    from: string,
    to: string,
    currency: string,
  ): Promise<SettlementPreview> {
    const report: ReportSummary = await this.store.getReportSummary(ownerId, {
      from,
      to,
      currency,
    });

    return {
      grossMinor: report.grossMinor,
      commissionMinor: report.commissionMinor,
      netMinor: report.netMinor,
      currency: report.currency,
      from: report.from,
      to: report.to,
      successfulCount: report.successfulCount,
    };
  }
}

export interface ReconciliationService {
  reconcile(payment: StoredPayment): Promise<string>;
}

export class ProviderReconciliationService implements ReconciliationService {
  constructor(private readonly provider: PaymentProvider) {}

  async reconcile(payment: StoredPayment): Promise<string> {
    if (!payment.providerPaymentId) {
      throw new Error("Payment has no provider reference.");
    }
    const verified = await this.provider.verifyPayment(payment.providerPaymentId);
    return verified.status;
  }
}
