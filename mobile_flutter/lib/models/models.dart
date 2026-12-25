import '../app_config.dart';
import '../core/formatters.dart';

Map<String, dynamic> asMap(Object? value) =>
    value is Map ? Map<String, dynamic>.from(value) : <String, dynamic>{};

List<Map<String, dynamic>> asMapList(Object? value) => value is List
    ? value.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
    : <Map<String, dynamic>>[];

List<String> asStringList(Object? value) => value is List
    ? value.whereType<String>().toList()
    : <String>[];

String str(Map<String, dynamic> json, String key, [String fallback = '']) =>
    json[key]?.toString() ?? fallback;

String? nullableStr(Map<String, dynamic> json, String key) =>
    json[key]?.toString();

int integer(Map<String, dynamic> json, String key, [int fallback = 0]) {
  final value = json[key];
  if (value is num) return value.round();
  return int.tryParse(value?.toString() ?? '') ?? fallback;
}

bool boolean(Map<String, dynamic> json, String key, [bool fallback = false]) {
  final value = json[key];
  if (value is bool) return value;
  if (value is String) return value.toLowerCase() == 'true';
  return fallback;
}

DateTime? date(Object? value) {
  if (value is DateTime) return value;
  if (value is String) return DateTime.tryParse(value);
  return null;
}

class PageInfo {
  final int limit;
  final int offset;
  final int total;

  const PageInfo({this.limit = 0, this.offset = 0, this.total = 0});

  factory PageInfo.fromJson(Map<String, dynamic> json) => PageInfo(
        limit: integer(json, 'limit'),
        offset: integer(json, 'offset'),
        total: integer(json, 'total'),
      );

  bool get hasMore => offset + limit < total;
  int get nextOffset => offset + limit;
}

class DashboardSummaryData {
  final String currency;
  final int revenueMinor;
  final int successfulCount;
  final int pendingCount;
  final int failedCount;
  final int activeLinkCount;
  final int? paymentLinkCount;
  final int? customerCount;
  final int? transactionCount;

  const DashboardSummaryData({
    required this.currency,
    required this.revenueMinor,
    required this.successfulCount,
    required this.pendingCount,
    required this.failedCount,
    required this.activeLinkCount,
    this.paymentLinkCount,
    this.customerCount,
    this.transactionCount,
  });

  factory DashboardSummaryData.fromJson(Map<String, dynamic> json) =>
      DashboardSummaryData(
        currency: str(json, 'currency', 'NGN'),
        revenueMinor: integer(json, 'revenueMinor'),
        successfulCount: integer(json, 'successfulCount'),
        pendingCount: integer(json, 'pendingCount'),
        failedCount: integer(json, 'failedCount'),
        activeLinkCount: integer(json, 'activeLinkCount'),
        paymentLinkCount: json['paymentLinkCount'] == null
            ? null
            : integer(json, 'paymentLinkCount'),
        customerCount: json['customerCount'] == null
            ? null
            : integer(json, 'customerCount'),
        transactionCount: json['transactionCount'] == null
            ? null
            : integer(json, 'transactionCount'),
      );
}

class RevenuePointData {
  final DateTime? periodStart;
  final int amountMinor;

  const RevenuePointData({this.periodStart, required this.amountMinor});

  factory RevenuePointData.fromJson(Map<String, dynamic> json) =>
      RevenuePointData(
        periodStart: date(json['periodStart']),
        amountMinor: integer(json, 'amountMinor'),
      );
}

class TransactionItem {
  final String id;
  final String reference;
  final String status;
  final int amountMinor;
  final int? merchantAmountMinor;
  final String currency;
  final String description;
  final String customerName;
  final String customerEmail;
  final String paymentMethod;
  final DateTime? createdAt;
  final DateTime? verifiedAt;

  const TransactionItem({
    required this.id,
    required this.reference,
    required this.status,
    required this.amountMinor,
    this.merchantAmountMinor,
    required this.currency,
    required this.description,
    required this.customerName,
    required this.customerEmail,
    required this.paymentMethod,
    this.createdAt,
    this.verifiedAt,
  });

  factory TransactionItem.fromJson(Map<String, dynamic> json) => TransactionItem(
        id: str(json, 'id'),
        reference: str(json, 'reference'),
        status: str(json, 'status', 'pending'),
        amountMinor: integer(json, 'amountMinor'),
        merchantAmountMinor: json['merchantAmountMinor'] == null
            ? null
            : integer(json, 'merchantAmountMinor'),
        currency: str(json, 'currency', 'NGN'),
        description: str(json, 'description', 'Payment'),
        customerName: str(json, 'customerName', 'Customer'),
        customerEmail: str(json, 'customerEmail'),
        paymentMethod: str(json, 'paymentMethod'),
        createdAt: date(json['createdAt']),
        verifiedAt: date(json['verifiedAt']),
      );

  /// Merchant allocation comes straight from the backend field. It is never
  /// derived by subtracting a locally calculated commission.
  int get displayedMerchantMinor => merchantAmountMinor ?? amountMinor;
}

class DashboardData {
  final DashboardSummaryData summary;
  final Map<String, List<RevenuePointData>> series;
  final List<TransactionItem> transactions;
  final List<PayoutTotalData>? payouts;

  const DashboardData({
    required this.summary,
    required this.series,
    required this.transactions,
    this.payouts,
  });

  factory DashboardData.fromJson(Map<String, dynamic> json) {
    final rawSeries = asMap(json['series']);
    return DashboardData(
      summary: DashboardSummaryData.fromJson(asMap(json['summary'])),
      series: rawSeries.map(
        (key, value) => MapEntry(
          key,
          asMapList(value).map(RevenuePointData.fromJson).toList(),
        ),
      ),
      transactions:
          asMapList(json['transactions']).map(TransactionItem.fromJson).toList(),
      payouts: json['payouts'] == null
          ? null
          : asMapList(json['payouts']).map(PayoutTotalData.fromJson).toList(),
    );
  }
}

class PaymentLinkFieldData {
  final String id;
  final String label;
  final String type;
  final bool required;
  final String? description;
  final String? placeholder;
  final List<String> options;

  const PaymentLinkFieldData({
    required this.id,
    required this.label,
    required this.type,
    required this.required,
    this.description,
    this.placeholder,
    this.options = const <String>[],
  });

  factory PaymentLinkFieldData.fromJson(Map<String, dynamic> json) =>
      PaymentLinkFieldData(
        id: str(json, 'id'),
        label: str(json, 'label', 'Field'),
        type: str(json, 'type', 'text'),
        required: boolean(json, 'required'),
        description: nullableStr(json, 'description'),
        placeholder: nullableStr(json, 'placeholder'),
        options: asStringList(json['options']),
      );

  Map<String, dynamic> toJson() => <String, dynamic>{
        'id': id,
        'label': label,
        'type': type,
        'required': required,
        if (description != null && description!.isNotEmpty)
          'description': description,
        if (placeholder != null && placeholder!.isNotEmpty)
          'placeholder': placeholder,
        if (options.isNotEmpty) 'options': options,
      };
}

class LinkStatsData {
  final int successfulPayments;
  final int pendingPayments;
  final int failedPayments;
  final String? lastPaymentAt;
  final int collectedMinor;

  const LinkStatsData({
    required this.successfulPayments,
    required this.pendingPayments,
    required this.failedPayments,
    this.lastPaymentAt,
    required this.collectedMinor,
  });

  factory LinkStatsData.fromJson(Map<String, dynamic> json) {
    final collected = asMapList(json['collected']);
    return LinkStatsData(
      successfulPayments: integer(json, 'successfulPayments'),
      pendingPayments: integer(json, 'pendingPayments'),
      failedPayments: integer(json, 'failedPayments'),
      lastPaymentAt: nullableStr(json, 'lastPaymentAt'),
      collectedMinor: collected.fold<int>(
        0,
        (sum, item) => sum + integer(item, 'amountMinor'),
      ),
    );
  }
}

class PaymentLinkItem {
  final String id;
  final String code;
  final String? slug;
  final String title;
  final String? description;
  final int amountMinor;
  final String currency;
  final String status;
  final List<PaymentLinkFieldData> customFields;
  final bool collectName;
  final bool collectEmail;
  final bool collectPhone;
  final DateTime? expiresAt;
  final DateTime? createdAt;
  final LinkStatsData stats;

  const PaymentLinkItem({
    required this.id,
    required this.code,
    this.slug,
    required this.title,
    this.description,
    required this.amountMinor,
    required this.currency,
    required this.status,
    required this.customFields,
    required this.collectName,
    required this.collectEmail,
    required this.collectPhone,
    this.expiresAt,
    this.createdAt,
    required this.stats,
  });

  factory PaymentLinkItem.fromJson(Map<String, dynamic> json) => PaymentLinkItem(
        id: str(json, 'id'),
        code: str(json, 'code'),
        slug: nullableStr(json, 'slug'),
        title: str(json, 'title', 'Payment link'),
        description: nullableStr(json, 'description'),
        amountMinor: integer(json, 'amountMinor'),
        currency: str(json, 'currency', 'NGN'),
        status: str(json, 'status', 'active'),
        customFields: asMapList(json['customFields'])
            .map(PaymentLinkFieldData.fromJson)
            .toList(),
        collectName: boolean(json, 'collectName', true),
        collectEmail: boolean(json, 'collectEmail', true),
        collectPhone: boolean(json, 'collectPhone'),
        expiresAt: date(json['expiresAt']),
        createdAt: date(json['createdAt']),
        stats: json['stats'] == null
            ? const LinkStatsData(
                successfulPayments: 0,
                pendingPayments: 0,
                failedPayments: 0,
                collectedMinor: 0,
              )
            : LinkStatsData.fromJson(asMap(json['stats'])),
      );

  String get shareUrl {
    final identifier = (slug ?? code).trim();
    return identifier.isEmpty
        ? AppConfig.siteUrl
        : '${AppConfig.siteUrl}/p/$identifier';
  }
}

class PaymentLinkSummaryData {
  final int totalLinks;
  final int successfulPayments;
  final int pendingPayments;
  final int failedPayments;
  final int refundedPayments;
  final int disputedPayments;
  final int collectedMinor;

  const PaymentLinkSummaryData({
    required this.totalLinks,
    required this.successfulPayments,
    required this.pendingPayments,
    required this.failedPayments,
    required this.refundedPayments,
    required this.disputedPayments,
    required this.collectedMinor,
  });

  factory PaymentLinkSummaryData.fromJson(Map<String, dynamic> json) {
    final collected = asMapList(json['collected']);
    return PaymentLinkSummaryData(
      totalLinks: integer(json, 'totalLinks'),
      successfulPayments: integer(json, 'successfulPayments'),
      pendingPayments: integer(json, 'pendingPayments'),
      failedPayments: integer(json, 'failedPayments'),
      refundedPayments: integer(json, 'refundedPayments') +
          integer(json, 'partiallyRefundedPayments'),
      disputedPayments: integer(json, 'disputedPayments'),
      collectedMinor: collected.fold<int>(
        0,
        (sum, item) => sum + integer(item, 'netCollectedMinor'),
      ),
    );
  }
}

class PayoutTotalData {
  final String currency;
  final String status;
  final int amountMinor;
  final int count;

  const PayoutTotalData({
    required this.currency,
    required this.status,
    required this.amountMinor,
    required this.count,
  });

  factory PayoutTotalData.fromJson(Map<String, dynamic> json) => PayoutTotalData(
        currency: str(json, 'currency', 'NGN'),
        status: str(json, 'status', 'pending'),
        amountMinor: integer(json, 'amountMinor'),
        count: integer(json, 'count'),
      );
}

class PayoutItem {
  final String id;
  final String status;
  final int amountMinor;
  final String currency;
  final String reference;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final String? bankName;
  final String? maskedAccountNumber;
  final String? accountName;
  /// False only when the backend has no recorded destination for this
  /// historical payout. Defaults to true for older backends.
  final bool destinationRecorded;

  const PayoutItem({
    required this.id,
    required this.status,
    required this.amountMinor,
    required this.currency,
    required this.reference,
    this.createdAt,
    this.updatedAt,
    this.bankName,
    this.maskedAccountNumber,
    this.accountName,
    this.destinationRecorded = true,
  });

  factory PayoutItem.fromJson(Map<String, dynamic> json) => PayoutItem(
        id: str(json, 'id'),
        status: str(json, 'status', 'pending'),
        amountMinor: integer(json, 'amountMinor'),
        currency: str(json, 'currency', 'NGN'),
        reference: str(json, 'reference', str(json, 'id')),
        createdAt: date(json['createdAt']),
        updatedAt: date(json['updatedAt']),
        bankName: nullableStr(json, 'bankName'),
        maskedAccountNumber: nullableStr(json, 'bankAccountNumber') ??
            nullableStr(json, 'accountNumber'),
        accountName: nullableStr(json, 'accountName'),
        destinationRecorded: json['destinationRecorded'] == null
            ? true
            : boolean(json, 'destinationRecorded'),
      );
}

class ReportSummaryData {
  final String currency;
  final DateTime? from;
  final DateTime? to;
  final int grossMinor;
  final int netMinor;
  final int successfulCount;
  final int refundedMinor;

  const ReportSummaryData({
    required this.currency,
    required this.from,
    required this.to,
    required this.grossMinor,
    required this.netMinor,
    required this.successfulCount,
    required this.refundedMinor,
  });

  factory ReportSummaryData.fromJson(Map<String, dynamic> json) =>
      ReportSummaryData(
        currency: str(json, 'currency', 'NGN'),
        from: date(json['from']),
        to: date(json['to']),
        grossMinor: integer(json, 'grossMinor'),
        netMinor: integer(json, 'netMinor'),
        successfulCount: integer(json, 'successfulCount'),
        refundedMinor: integer(json, 'refundedMinor'),
      );
}

class ProfileData {
  final String id;
  final String fullName;
  final String email;
  final String phone;
  final String accountType;
  final String? businessName;

  const ProfileData({
    required this.id,
    required this.fullName,
    required this.email,
    required this.phone,
    required this.accountType,
    this.businessName,
  });

  factory ProfileData.fromJson(Map<String, dynamic> json) => ProfileData(
        id: str(json, 'id'),
        fullName: str(json, 'fullName', 'SHONAX user'),
        email: str(json, 'email'),
        phone: str(json, 'phone'),
        accountType: str(json, 'accountType', 'individual'),
        businessName: nullableStr(json, 'businessName'),
      );
}

class AccountSettingsData {
  final String payoutCurrency;
  final String timezone;
  final String theme;
  final String language;
  final String country;
  final String dateFormat;
  final String currencyDisplay;
  final bool notificationsEnabled;
  final Map<String, dynamic> notificationPreferences;
  final DateTime? updatedAt;

  const AccountSettingsData({
    required this.payoutCurrency,
    required this.timezone,
    required this.theme,
    required this.language,
    required this.country,
    required this.dateFormat,
    required this.currencyDisplay,
    required this.notificationsEnabled,
    required this.notificationPreferences,
    this.updatedAt,
  });

  factory AccountSettingsData.fromJson(Map<String, dynamic> json) =>
      AccountSettingsData(
        payoutCurrency: str(json, 'payoutCurrency', 'NGN'),
        timezone: str(json, 'timezone', 'Africa/Lagos'),
        theme: str(json, 'theme', 'light'),
        language: str(json, 'language', 'en'),
        country: str(json, 'country', 'NG'),
        dateFormat: str(json, 'dateFormat', 'system'),
        currencyDisplay: str(json, 'currencyDisplay', 'symbol'),
        notificationsEnabled: boolean(json, 'notificationsEnabled', true),
        notificationPreferences: asMap(json['notificationPreferences']),
        updatedAt: date(json['updatedAt']),
      );
}

class PayoutAccountData {
  final bool hasAccount;
  final bool settlementReady;
  final String? bankName;
  final String? maskedAccountNumber;
  final String? accountName;
  /// Backend outcome flags. Only used to describe what really happened.
  final bool updated;
  final bool unchanged;
  final bool alreadyConnected;

  const PayoutAccountData({
    required this.hasAccount,
    required this.settlementReady,
    this.bankName,
    this.maskedAccountNumber,
    this.accountName,
    this.updated = false,
    this.unchanged = false,
    this.alreadyConnected = false,
  });

  factory PayoutAccountData.fromJson(Map<String, dynamic> json) {
    final payout = asMap(json['payout']);
    return PayoutAccountData(
      hasAccount: boolean(json, 'hasAccount'),
      settlementReady: boolean(payout, 'settlementReady'),
      bankName: nullableStr(payout, 'bankName'),
      maskedAccountNumber: nullableStr(payout, 'accountNumber'),
      accountName: nullableStr(payout, 'verifiedAccountName'),
      updated: boolean(json, 'updated'),
      unchanged: boolean(json, 'unchanged'),
      alreadyConnected: boolean(json, 'alreadyConnected'),
    );
  }
}

class MfaStatusData {
  final bool enabled;
  final String aal;
  final int recoveryCodesRemaining;
  final int factorCount;

  const MfaStatusData({
    required this.enabled,
    required this.aal,
    required this.recoveryCodesRemaining,
    required this.factorCount,
  });

  factory MfaStatusData.fromJson(Map<String, dynamic> json) => MfaStatusData(
        enabled: boolean(json, 'enabled'),
        aal: str(json, 'aal', 'aal1'),
        recoveryCodesRemaining: integer(json, 'recoveryCodesRemaining'),
        factorCount: asMapList(json['factors']).length,
      );
}

class NotificationItem {
  final String id;
  final String title;
  final String body;
  final String category;
  final bool read;
  final DateTime? createdAt;

  const NotificationItem({
    required this.id,
    required this.title,
    required this.body,
    required this.category,
    required this.read,
    this.createdAt,
  });

  factory NotificationItem.fromJson(Map<String, dynamic> json) =>
      NotificationItem(
        id: str(json, 'id'),
        title: str(json, 'title', 'Notification'),
        body: str(json, 'body'),
        category: str(json, 'category'),
        read: json['readAt'] != null,
        createdAt: date(json['createdAt']),
      );
}

class NotificationData {
  final List<NotificationItem> items;
  final int unreadCount;
  final int total;

  const NotificationData({
    required this.items,
    required this.unreadCount,
    required this.total,
  });

  factory NotificationData.fromJson(Map<String, dynamic> json) =>
      NotificationData(
        items: asMapList(json['items']).map(NotificationItem.fromJson).toList(),
        unreadCount: integer(json, 'unreadCount'),
        total: integer(json, 'total'),
      );
}

class PublicPaymentLinkData {
  final String code;
  final String? slug;
  final String title;
  final String? description;
  final int amountMinor;
  final String currency;
  final String status;
  final bool checkoutAvailable;
  final bool currencySupported;
  final bool providerConfigured;
  final bool payoutReady;
  final bool collectName;
  final bool collectEmail;
  final bool collectPhone;
  final List<PaymentLinkFieldData> customFields;

  const PublicPaymentLinkData({
    required this.code,
    this.slug,
    required this.title,
    this.description,
    required this.amountMinor,
    required this.currency,
    required this.status,
    required this.checkoutAvailable,
    required this.currencySupported,
    required this.providerConfigured,
    required this.payoutReady,
    required this.collectName,
    required this.collectEmail,
    required this.collectPhone,
    required this.customFields,
  });

  factory PublicPaymentLinkData.fromJson(Map<String, dynamic> json) =>
      PublicPaymentLinkData(
        code: str(json, 'code'),
        slug: nullableStr(json, 'slug'),
        title: str(json, 'title', 'Payment link'),
        description: nullableStr(json, 'description'),
        amountMinor: integer(json, 'amountMinor'),
        currency: str(json, 'currency', 'NGN'),
        status: str(json, 'status', 'active'),
        checkoutAvailable: boolean(json, 'checkoutAvailable'),
        currencySupported: boolean(json, 'currencySupported', true),
        providerConfigured: boolean(json, 'providerConfigured', true),
        payoutReady: boolean(json, 'payoutReady'),
        collectName: boolean(json, 'collectName', true),
        collectEmail: boolean(json, 'collectEmail', true),
        collectPhone: boolean(json, 'collectPhone'),
        customFields: asMapList(json['customFields'])
            .map(PaymentLinkFieldData.fromJson)
            .toList(),
      );
}

class FxQuoteData {
  final String id;
  final int convertedAmountMinor;
  final String targetCurrency;
  final int? estimatedProcessingFeeMinor;
  final int? estimatedTotalMinor;
  final DateTime? expiresAt;

  const FxQuoteData({
    required this.id,
    required this.convertedAmountMinor,
    required this.targetCurrency,
    this.estimatedProcessingFeeMinor,
    this.estimatedTotalMinor,
    this.expiresAt,
  });

  factory FxQuoteData.fromJson(Map<String, dynamic> json) => FxQuoteData(
        id: str(json, 'id', str(json, 'quoteId')),
        convertedAmountMinor: integer(json, 'convertedAmountMinor'),
        targetCurrency: str(json, 'currency', str(json, 'targetCurrency', 'NGN')),
        estimatedProcessingFeeMinor: json['estimatedProcessingFeeMinor'] == null
            ? null
            : integer(json, 'estimatedProcessingFeeMinor'),
        estimatedTotalMinor: json['estimatedTotalMinor'] == null
            ? null
            : integer(json, 'estimatedTotalMinor'),
        expiresAt: date(json['expiresAt']),
      );
}

class CheckoutData {
  final String reference;
  final String checkoutUrl;
  final int amountMinor;
  final String currency;
  final String status;

  const CheckoutData({
    required this.reference,
    required this.checkoutUrl,
    required this.amountMinor,
    required this.currency,
    required this.status,
  });

  factory CheckoutData.fromJson(Map<String, dynamic> json) => CheckoutData(
        reference: str(json, 'reference'),
        checkoutUrl: str(json, 'checkoutUrl', str(json, 'authorizationUrl')),
        amountMinor: integer(json, 'amountMinor'),
        currency: str(json, 'currency', 'NGN'),
        status: str(json, 'status', 'pending'),
      );
}

class PaymentStatusData {
  final String reference;
  final String status;
  final int amountMinor;
  final int? chargedAmountMinor;
  final String currency;
  final String? paymentLinkCode;
  final String? paymentLinkSlug;
  final String? paymentLinkTitle;
  final DateTime? verifiedAt;

  const PaymentStatusData({
    required this.reference,
    required this.status,
    required this.amountMinor,
    this.chargedAmountMinor,
    required this.currency,
    this.paymentLinkCode,
    this.paymentLinkSlug,
    this.paymentLinkTitle,
    this.verifiedAt,
  });

  factory PaymentStatusData.fromJson(Map<String, dynamic> json) =>
      PaymentStatusData(
        reference: str(json, 'reference'),
        status: str(json, 'status', 'pending'),
        amountMinor: integer(json, 'amountMinor'),
        chargedAmountMinor: json['chargedAmountMinor'] == null
            ? null
            : integer(json, 'chargedAmountMinor'),
        currency: str(json, 'currency', 'NGN'),
        paymentLinkCode: nullableStr(json, 'paymentLinkCode'),
        paymentLinkSlug: nullableStr(json, 'paymentLinkSlug'),
        paymentLinkTitle: nullableStr(json, 'paymentLinkTitle'),
        verifiedAt: date(json['verifiedAt']),
      );

  bool get isSuccessful => status == 'successful';
  bool get isTerminal => const <String>{
        'successful',
        'failed',
        'cancelled',
        'refunded',
        'partially_refunded',
        'disputed',
      }.contains(status);
}

String paymentTone(String status) => switch (status) {
      'successful' => 'success',
      'pending' || 'processing' || 'requires_action' => 'pending',
      'failed' || 'cancelled' || 'disputed' => 'danger',
      _ => 'neutral',
    };

String shortReference(String reference) => reference.length <= 16
    ? reference
    : '${reference.substring(0, 10)}…${reference.substring(reference.length - 5)}';

String greeting(String status) => statusLabel(status);
