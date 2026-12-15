import type {
  AccountSettings,
  NotificationCategory,
  NotificationDeliveryRecord,
  PaymentStatus,
} from "../../contracts/index.js";
import type { DataStore, StoredPayment } from "../data/types.js";
import type { Logger } from "../logger.js";
import {
  EmailDeliveryError,
  type EmailProvider,
  type EmailMessage,
} from "./email-provider.js";

export type NotifyInput = {
  ownerId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
  /** Stable key that guarantees one notification per business event. */
  dedupeKey: string;
  recipientEmail?: string | null;
  /** Call-to-action link. Defaults to the merchant notification centre. */
  actionUrl?: string | null;
  actionLabel?: string | null;
};

export type NotificationOutcome =
  | "skipped_disabled"
  | "skipped_category"
  | "skipped_channel"
  | "duplicate"
  | "created";

function categoryEnabled(
  preferences: AccountSettings["notificationPreferences"],
  category: NotificationCategory,
): boolean {
  switch (category) {
    case "payment_successful":
      return preferences.successfulPayments;
    case "payment_failed":
      return preferences.failedPayments;
    case "payment_pending":
      return preferences.pendingPayments;
    case "payment_link_activity":
      return preferences.paymentLinkActivity;
    case "security_alert":
      return preferences.securityAlerts;
    case "account_update":
      return preferences.accountUpdates;
    case "payout_account":
      return preferences.payoutAccount;
    default:
      return false;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function minorUnitExponent(currency: string): number {
  try {
    return (
      new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency,
      }).resolvedOptions().maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

function formatAmount(amountMinor: number, currency: string): string {
  const code = currency.toUpperCase();
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: code,
      // The default `en` locale renders NGN as "NGN" unless the narrow
      // symbol is requested. Naira must always display as ₦.
      currencyDisplay: code === "NGN" ? "narrowSymbol" : "symbol",
    }).format(amountMinor / 10 ** minorUnitExponent(code));
  } catch {
    return code === "NGN"
      ? `₦${(amountMinor / 100).toFixed(2)}`
      : `${code} ${(amountMinor / 100).toFixed(2)}`;
  }
}

function paymentCategory(status: PaymentStatus): NotificationCategory {
  if (status === "successful") return "payment_successful";
  if (
    [
      "failed",
      "cancelled",
      "disputed",
      "refunded",
      "partially_refunded",
    ].includes(status)
  ) {
    // Refunds and disputes are post-payment exceptions; there is no separate
    // notification category for them, so they use the failed-payment setting
    // rather than being silently labelled "pending".
    return "payment_failed";
  }
  return "payment_pending";
}

/**
 * Buyer-facing wording per payment status. Refunds and disputes are
 * deliberately distinct from failures: the buyer was charged first.
 */
function buyerOutcome(
  payment: StoredPayment,
  status: PaymentStatus,
): { label: string; message: string } {
  // The buyer paid the fee-inclusive total when the provider added its fee.
  const amount = formatAmount(
    payment.providerChargedMinor ?? payment.amountMinor,
    payment.currency,
  );
  switch (status) {
    case "successful":
      return {
        label: "Payment successful",
        message: `Your payment of ${amount} (${payment.currency}) was successful.`,
      };
    case "refunded":
      return {
        label: "Payment refunded",
        message: `Your payment of ${amount} (${payment.currency}) was refunded.`,
      };
    case "partially_refunded":
      return {
        label: "Payment partially refunded",
        message: `Your payment of ${amount} (${payment.currency}) was partially refunded.`,
      };
    case "disputed":
      return {
        label: "Payment disputed",
        message: `A dispute was opened for your payment of ${amount} (${payment.currency}). Your bank or SHONAX support can help with the next step.`,
      };
    case "failed":
      return {
        label: "Payment failed",
        message: `Your payment attempt of ${amount} (${payment.currency}) failed and was not completed.`,
      };
    case "cancelled":
      return {
        label: "Payment cancelled",
        message: `Your payment attempt of ${amount} (${payment.currency}) was cancelled and was not completed.`,
      };
    default:
      return {
        label: "Payment pending",
        message: `Your payment of ${amount} (${payment.currency}) is awaiting confirmation.`,
      };
  }
}

/**
 * Reliable, honest notification delivery.
 *
 * - In-app notifications are persisted for the authenticated owner only.
 * - Email is queued with a delivery record, attempted through the configured
 *   provider and retried with exponential backoff.
 * - When no provider is configured the delivery is recorded as
 *   `not_configured`; it is never reported as delivered.
 */
export class NotificationService {
  constructor(
    private readonly store: DataStore,
    private readonly email: EmailProvider,
    private readonly logger: Logger,
    private readonly options: {
      siteUrl: string;
      retryMaxAttempts: number;
      retryBaseDelayMs: number;
      now?: () => number;
    },
  ) {}

  private now(): number {
    return this.options.now ? this.options.now() : Date.now();
  }

  async notify(input: NotifyInput): Promise<NotificationOutcome> {
    let settings: AccountSettings;
    try {
      settings = await this.store.getAccountSettings(input.ownerId);
    } catch (error) {
      this.logger.warn(
        { err: error, ownerId: input.ownerId },
        "Notification preferences could not be loaded; notification skipped",
      );
      return "skipped_disabled";
    }

    if (!settings.notificationsEnabled) return "skipped_disabled";
    if (!categoryEnabled(settings.notificationPreferences, input.category)) {
      return "skipped_category";
    }

    const inApp = settings.notificationPreferences.inApp;
    const email = settings.notificationPreferences.email;
    if (!inApp && !email) return "skipped_channel";

    const record = await this.store.createNotification({
      ownerId: input.ownerId,
      category: input.category,
      title: input.title,
      body: input.body,
      metadata: input.metadata ?? {},
      dedupeKey: input.dedupeKey,
      inApp,
    });

    if (!record.created) return "duplicate";

    if (email) {
      const recipient =
        input.recipientEmail ?? (await this.lookupEmail(input.ownerId));
      await this.enqueueEmail(record.id, input, recipient);
    }

    return "created";
  }

  private async lookupEmail(ownerId: string): Promise<string | null> {
    try {
      const profile = await this.store.getProfile(ownerId);
      return profile?.email?.trim() || null;
    } catch (error) {
      this.logger.warn(
        { err: error, ownerId },
        "Notification recipient lookup failed",
      );
      return null;
    }
  }

  private async enqueueEmail(
    notificationId: string,
    input: NotifyInput,
    recipient: string | null,
  ): Promise<void> {
    const nowIso = new Date(this.now()).toISOString();

    if (!recipient) {
      await this.store.createNotificationDelivery({
        notificationId,
        ownerId: input.ownerId,
        channel: "email",
        recipient: "",
        subject: input.title,
        body: input.body,
        status: "skipped",
        lastError: "no_recipient_email",
        nextAttemptAt: nowIso,
        actionUrl: input.actionUrl ?? null,
        actionLabel: input.actionLabel ?? null,
      });
      return;
    }

    if (!this.email.configured) {
      await this.store.createNotificationDelivery({
        notificationId,
        ownerId: input.ownerId,
        channel: "email",
        recipient,
        subject: input.title,
        body: input.body,
        status: "not_configured",
        lastError: "email_provider_not_configured",
        nextAttemptAt: nowIso,
        actionUrl: input.actionUrl ?? null,
        actionLabel: input.actionLabel ?? null,
      });
      this.logger.warn(
        { notificationId, provider: this.email.name },
        "Email notification not sent because no provider is configured",
      );
      return;
    }

    const deliveryId = await this.store.createNotificationDelivery({
      notificationId,
      ownerId: input.ownerId,
      channel: "email",
      recipient,
      subject: input.title,
      body: input.body,
      status: "queued",
      lastError: null,
      nextAttemptAt: nowIso,
      actionUrl: input.actionUrl ?? null,
      actionLabel: input.actionLabel ?? null,
    });

    await this.deliver({
      id: deliveryId,
      notificationId,
      ownerId: input.ownerId,
      channel: "email",
      recipient,
      subject: input.title,
      body: input.body,
      status: "queued",
      attempts: 0,
      maxAttempts: this.options.retryMaxAttempts,
      lastError: null,
      nextAttemptAt: nowIso,
      providerMessageId: null,
      actionUrl: input.actionUrl ?? null,
      actionLabel: input.actionLabel ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  private async deliver(delivery: NotificationDeliveryRecord): Promise<void> {
    const attempt = delivery.attempts + 1;
    // Buyer emails carry their own destination (payment result/receipt).
    // Merchant notifications fall back to the notification centre.
    const actionUrl =
      delivery.actionUrl ?? `${this.options.siteUrl}/dashboard/notifications`;
    const actionLabel =
      delivery.actionLabel ?? "Open your SHONAX notification center";
    const message: EmailMessage = {
      to: delivery.recipient,
      subject: delivery.subject,
      text: `${delivery.body}\n\n${actionLabel}: ${actionUrl}`,
      html: `<!doctype html><html><body style="font-family:system-ui,sans-serif;color:#202824;line-height:1.6">
<p style="margin:0 0 8px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#103d32">SHONAX</p>
<h1 style="margin:0 0 12px;font-size:20px">${escapeHtml(delivery.subject)}</h1>
<p style="margin:0 0 20px">${escapeHtml(delivery.body)}</p>
<p style="margin:0"><a href="${escapeHtml(actionUrl)}" style="color:#103d32">${escapeHtml(actionLabel)}</a></p>
</body></html>`,
    };

    try {
      const result = await this.email.send(message);
      const nowIso = new Date(this.now()).toISOString();
      await this.store.updateNotificationDelivery({
        id: delivery.id,
        status: "delivered",
        attempts: attempt,
        lastError: null,
        nextAttemptAt: nowIso,
        providerMessageId: result.providerMessageId,
      });
      this.logger.info(
        { notificationId: delivery.notificationId, provider: this.email.name },
        "Notification email delivered",
      );
    } catch (error) {
      const code =
        error instanceof EmailDeliveryError ? error.code : "email_delivery_failed";
      const exhausted = attempt >= delivery.maxAttempts;
      const delay =
        this.options.retryBaseDelayMs * 2 ** Math.max(0, attempt - 1);
      await this.store.updateNotificationDelivery({
        id: delivery.id,
        status: exhausted ? "failed" : "queued",
        attempts: attempt,
        lastError: code,
        nextAttemptAt: new Date(this.now() + delay).toISOString(),
        providerMessageId: null,
      });
      this.logger.warn(
        {
          notificationId: delivery.notificationId,
          attempts: attempt,
          exhausted,
          code,
        },
        "Notification email delivery failed",
      );
    }
  }

  /** Retry worker entry point. Safe to call on an interval or from tests. */
  async processDueDeliveries(limit = 25): Promise<number> {
    if (!this.email.configured) return 0;

    const due = await this.store.listDueNotificationDeliveries(
      new Date(this.now()).toISOString(),
      limit,
    );

    for (const delivery of due) {
      await this.deliver(delivery);
    }

    return due.length;
  }

  async paymentStatusChanged(
    payment: StoredPayment,
    status: PaymentStatus,
  ): Promise<void> {
    const category = paymentCategory(status);
    const amount = formatAmount(payment.amountMinor, payment.currency);
    const reference = payment.reference;

    const title =
      category === "payment_successful"
        ? `Payment received — ${amount}`
        : category === "payment_failed"
          ? `Payment ${status} — ${amount}`
          : `Payment pending — ${amount}`;

    const body =
      category === "payment_successful"
        ? `A customer payment of ${amount} (${payment.currency}) was confirmed by the provider. Reference ${reference}.`
        : category === "payment_failed"
          ? `A payment attempt for ${amount} (${payment.currency}) ended as ${status}. Reference ${reference}.`
          : `A payment of ${amount} (${payment.currency}) is awaiting provider confirmation. Reference ${reference}.`;

    let linkTitle: string | null = null;
    if (payment.paymentLinkId) {
      try {
        const link = await this.store.getPaymentLink(
          payment.ownerId,
          payment.paymentLinkId,
        );
        linkTitle = link?.title ?? null;
      } catch {
        linkTitle = null;
      }
    }

    await this.notify({
      ownerId: payment.ownerId,
      category,
      title,
      body: linkTitle ? `${body} Link: ${linkTitle}.` : body,
      dedupeKey: `payment:${payment.id}:${category}`,
      metadata: {
        paymentId: payment.id,
        reference: payment.reference,
        status,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        paymentLinkId: payment.paymentLinkId,
        customerName: payment.customerName,
      },
    });
  }

  /**
   * Buyer-facing payment outcome email. Deduped per payment+category via
   * a dedicated (inApp=false) notification record, so retries of webhook
   * or callback reconciliation never send twice and the record never
   * appears in the merchant's notification centre. Best-effort: delivery
   * goes through the same queued/retrying email pipeline as owner mail.
   */
  async buyerPaymentEmail(
    payment: StoredPayment,
    status: PaymentStatus,
  ): Promise<void> {
    const buyerEmail = payment.customerEmail?.trim();
    if (!buyerEmail) return;

    const category = paymentCategory(status);
    // Pending/processing outcomes never claim success to the buyer.
    if (category === "payment_pending") return;

    let settings: AccountSettings;
    try {
      settings = await this.store.getAccountSettings(payment.ownerId);
    } catch {
      return;
    }
    if (!settings.notificationsEnabled) return;
    if (!categoryEnabled(settings.notificationPreferences, category)) return;
    if (!settings.notificationPreferences.email) return;

    const amount = formatAmount(payment.amountMinor, payment.currency);
    const outcome = buyerOutcome(payment, status);
    const title = `${outcome.label} — ${amount}`;
    const body = `${outcome.message} Reference ${payment.reference}.`;
    const actionUrl = `${this.options.siteUrl.replace(/\/+$/, "")}/pay/result?reference=${encodeURIComponent(payment.reference)}`;

    const dedupeKey = `payment-buyer:${payment.id}:${category}`;
    const record = await this.store.createNotification({
      ownerId: payment.ownerId,
      category,
      title,
      body,
      metadata: {
        audience: "buyer",
        paymentId: payment.id,
        reference: payment.reference,
        status,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
      },
      dedupeKey,
      inApp: false,
    });
    if (!record.created) return;

    await this.enqueueEmail(
      record.id,
      {
        ownerId: payment.ownerId,
        category,
        title,
        body,
        dedupeKey,
        recipientEmail: buyerEmail,
        metadata: {},
        actionUrl,
        actionLabel: "View your payment result",
      },
      buyerEmail,
    );
  }

  async paymentLinkActivity(
    ownerId: string,
    link: { id: string; code: string; title: string; status: string; updatedAt?: string | null },
    action: "created" | "updated" | "disabled",
  ): Promise<void> {
    const verbs: Record<typeof action, string> = {
      created: "created",
      updated: "updated",
      disabled: "disabled",
    };

    await this.notify({
      ownerId,
      category: "payment_link_activity",
      title: `Payment link ${verbs[action]} — ${link.title}`,
      body: `Your payment link “${link.title}” (${link.code}) was ${verbs[action]} from the SHONAX backend.`,
      // Deterministic per link version: retries of the same activity
      // notification dedupe, while a genuinely later update (new
      // updatedAt) still notifies.
      dedupeKey: `payment-link:${link.id}:${action}:${link.updatedAt ?? link.status}`,
      metadata: {
        paymentLinkId: link.id,
        code: link.code,
        status: link.status,
        action,
      },
    });
  }

  async securityEvent(
    ownerId: string,
    input: {
      action: string;
      summary: string;
      dedupeKey: string;
      metadata?: Record<string, unknown>;
    },
  ): Promise<void> {
    await this.notify({
      ownerId,
      category: "security_alert",
      title: "Security update on your SHONAX account",
      body: input.summary,
      dedupeKey: `security:${input.action}:${input.dedupeKey}`,
      metadata: { action: input.action, ...(input.metadata ?? {}) },
    });
  }

  async accountEvent(
    ownerId: string,
    input: {
      category: Extract<NotificationCategory, "account_update" | "payout_account">;
      title: string;
      body: string;
      dedupeKey: string;
      metadata?: Record<string, unknown>;
    },
  ): Promise<void> {
    await this.notify({
      ownerId,
      category: input.category,
      title: input.title,
      body: input.body,
      dedupeKey: input.dedupeKey,
      metadata: input.metadata ?? {},
    });
  }
}
