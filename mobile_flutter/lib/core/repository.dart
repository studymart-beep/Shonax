library shonax_app.core;

import '../app_config.dart';
import '../models/models.dart';
import 'api_client.dart';

class RepositoryCache {
  final _entries = <String, _Entry>{};

  Future<T> load<T>(
    String key,
    Duration ttl,
    Future<T> Function() loader, {
    bool force = false,
  }) async {
    if (!force) {
      final entry = _entries[key];
      if (entry != null && entry.expires.isAfter(DateTime.now())) {
        return entry.value as T;
      }
    }
    final value = await loader();
    _entries[key] = _Entry(value, DateTime.now().add(ttl));
    return value;
  }

  void clear() => _entries.clear();

  void remove(String key) => _entries.remove(key);
}

class _Entry {
  const _Entry(this.value, this.expires);

  final Object? value;
  final DateTime expires;
}

/// Maps the existing Express endpoints into typed objects for native screens.
/// Read results are held only in memory for a few seconds to avoid duplicate
/// requests during navigation; nothing financial is written to disk here.
class AppRepository {
  AppRepository(this._api);

  final ApiClient _api;
  final RepositoryCache _cache = RepositoryCache();

  static const _shortCache = Duration(seconds: 12);
  static const _profileCache = Duration(seconds: 45);

  void invalidate() => _cache.clear();

  Future<bool> registrationAttempt(String email) async {
    try {
      await _api.postMap(
        '/api/v1/public/registration/attempts',
        body: {'email': email},
        anonymous: true,
      );
      return true;
    } on ApiException catch (error) {
      if (error.code == 'registration_rate_limited') rethrow;
      // A network hiccup must not silently block a legitimate signup; the
      // backend still enforces the same policy on Supabase auth triggers.
      if (error.retryable) return true;
      rethrow;
    }
  }

  Future<Map<String, dynamic>> sessionMe() =>
      _api.getMap('/api/v1/auth/me');

  Future<DashboardData> dashboard({String range = 'daily', bool force = false}) =>
      _cache.load(
        'dashboard:$range',
        _shortCache,
        () async => DashboardData.fromJson(
          await _api.getMap('/api/v1/dashboard', query: {'range': range}),
        ),
        force: force,
      );

  Future<ApiResponse<List<TransactionItem>>> transactions({
    String? status,
    String? search,
    DateTime? from,
    DateTime? to,
    int offset = 0,
    bool force = false,
  }) =>
      _cache.load(
        'transactions:$status:$search:${from?.toIso8601String()}:${to?.toIso8601String()}:$offset',
        _shortCache,
        () async {
          final response = await _api.getListWithPage(
            '/api/v1/transactions',
            query: {
              'limit': AppConfig.pageSize,
              'offset': offset,
              'status': status,
              'search': search,
              'from': from?.toUtc().toIso8601String(),
              'to': to?.toUtc().toIso8601String(),
            },
          );
          return ApiResponse<List<TransactionItem>>(
            response.data.map(TransactionItem.fromJson).toList(),
            page: response.page,
          );
        },
        force: force,
      );

  Future<TransactionItem> transaction(String id) async => TransactionItem.fromJson(
        await _api.getMap('/api/v1/transactions/$id'),
      );

  Future<ApiResponse<List<PaymentLinkItem>>> paymentLinks({
    String? status,
    String? search,
    int offset = 0,
    bool force = false,
  }) =>
      _cache.load(
        'links:$status:$search:$offset',
        _shortCache,
        () async {
          final response = await _api.getListWithPage(
            '/api/v1/payment-links',
            query: {
              'limit': AppConfig.pageSize,
              'offset': offset,
              'status': status,
              'search': search,
            },
          );
          return ApiResponse<List<PaymentLinkItem>>(
            response.data.map(PaymentLinkItem.fromJson).toList(),
            page: response.page,
          );
        },
        force: force,
      );

  Future<PaymentLinkSummaryData> linkSummary({bool force = false}) =>
      _cache.load(
        'link-summary',
        _shortCache,
        () async => PaymentLinkSummaryData.fromJson(
          await _api.getMap('/api/v1/payment-links/summary'),
        ),
        force: force,
      );

  Future<PaymentLinkItem> paymentLink(String id) async => PaymentLinkItem.fromJson(
        await _api.getMap('/api/v1/payment-links/$id'),
      );

  Future<PaymentLinkItem> createLink(Map<String, dynamic> body) async {
    final result = await _api.postMap('/api/v1/payment-links', body: body);
    invalidate();
    return PaymentLinkItem.fromJson(result);
  }

  Future<PaymentLinkItem> updateLink(String id, Map<String, dynamic> body) async {
    final result = await _api.patchMap('/api/v1/payment-links/$id', body: body);
    invalidate();
    return PaymentLinkItem.fromJson(result);
  }

  Future<void> deactivateLink(String id) async {
    await _api.deleteMap('/api/v1/payment-links/$id');
    invalidate();
  }

  Future<ApiResponse<List<Map<String, dynamic>>>> linkPayments(
    String id, {
    int offset = 0,
  }) =>
      _api.getListWithPage(
        '/api/v1/payment-links/$id/payments',
        query: {'limit': AppConfig.pageSize, 'offset': offset},
      );

  /// Every per-status payout total. Null means the backend aggregate is
  /// unavailable (never zero), so the UI can say "Unavailable" instead of
  /// showing a fabricated ₦0.
  Future<List<PayoutTotalData>?> payoutTotals({bool force = false}) =>
      _cache.load(
        'payout-summary',
        _shortCache,
        () async {
          final result = await _api.getMap('/api/v1/payouts/summary');
          final raw = result['totals'];
          if (raw == null) return null;
          return asMapList(raw).map(PayoutTotalData.fromJson).toList();
        },
        force: force,
      );

  Future<ApiResponse<List<PayoutItem>>> payouts({
    String? status,
    int offset = 0,
    bool force = false,
  }) =>
      _cache.load(
        'payouts:$status:$offset',
        _shortCache,
        () async {
          final response = await _api.getListWithPage(
            '/api/v1/payouts',
            query: {
              'limit': AppConfig.pageSize,
              'offset': offset,
              'status': status,
            },
          );
          return ApiResponse<List<PayoutItem>>(
            response.data.map(PayoutItem.fromJson).toList(),
            page: response.page,
          );
        },
        force: force,
      );

  Future<ReportSummaryData> reportSummary({
    required DateTime from,
    required DateTime to,
    bool force = false,
  }) =>
      _cache.load(
        'report:${from.toIso8601String()}:${to.toIso8601String()}',
        Duration(minutes: 1),
        () async => ReportSummaryData.fromJson(
          await _api.getMap(
            '/api/v1/reports/summary',
            query: {
              'from': from.toUtc().toIso8601String(),
              'to': to.toUtc().toIso8601String(),
            },
          ),
        ),
        force: force,
      );

  Future<DownloadedFile> transactionCsv({
    required DateTime from,
    required DateTime to,
  }) =>
      _api.download(
        '/api/v1/reports/export.csv',
        query: {
          'from': from.toUtc().toIso8601String(),
          'to': to.toUtc().toIso8601String(),
        },
      );

  Future<DownloadedFile> linkReport({
    required String linkId,
    required String format,
    required List<String> statuses,
    required List<String> customerFields,
    required List<String> transactionColumns,
  }) =>
      _api.download(
        '/api/v1/payment-links/$linkId/export',
        method: 'POST',
        body: {
          'format': format,
          'statuses': statuses,
          'customerFields': customerFields,
          'transactionColumns': transactionColumns,
        },
      );

  Future<ProfileData> profile({bool force = false}) => _cache.load(
        'profile',
        _profileCache,
        () async => ProfileData.fromJson(
          await _api.getMap('/api/v1/account/profile'),
        ),
        force: force,
      );

  Future<ProfileData> saveProfile(Map<String, dynamic> body) async {
    final result = await _api.patchMap('/api/v1/account/profile', body: body);
    invalidate();
    return ProfileData.fromJson(result);
  }

  Future<AccountSettingsData> settings({bool force = false}) => _cache.load(
        'settings',
        _profileCache,
        () async => AccountSettingsData.fromJson(
          await _api.getMap('/api/v1/account/settings'),
        ),
        force: force,
      );

  Future<AccountSettingsData> saveSettings(Map<String, dynamic> body) async {
    final result = await _api.patchMap('/api/v1/account/settings', body: body);
    invalidate();
    return AccountSettingsData.fromJson(result);
  }

  Future<PayoutAccountData> payoutAccount({bool force = false}) => _cache.load(
        'payout-account',
        _profileCache,
        () async => PayoutAccountData.fromJson(
          await _api.getMap('/api/v1/account/payout-account'),
        ),
        force: force,
      );

  Future<List<(String, String)>> payoutBanks() async {
    final result = await _api.getMap('/api/v1/account/payout-account/banks');
    return asMapList(result['banks'])
        .map(
          (bank) => (
            str(bank, 'code'),
            str(bank, 'name'),
          ),
        )
        .toList();
  }

  Future<PayoutAccountData> savePayoutAccount({
    required String bankName,
    required String accountNumber,
    bool confirmChange = false,
  }) async {
    final result = await _api.postMap(
      '/api/v1/account/payout-account',
      body: {
        'bankName': bankName,
        'accountNumber': accountNumber,
        if (confirmChange) 'confirmChange': true,
      },
    );
    invalidate();
    return PayoutAccountData.fromJson(result);
  }

  Future<MfaStatusData> mfaStatus({bool force = false}) => _cache.load(
        'mfa-status',
        _profileCache,
        () async => MfaStatusData.fromJson(
          await _api.getMap('/api/v1/account/mfa/status'),
        ),
        force: force,
      );

  Future<List<String>> generateRecoveryCodes() async {
    final result = await _api.postMap('/api/v1/account/mfa/recovery-codes');
    invalidate();
    return asStringList(result['codes']);
  }

  Future<bool> recoverMfa(String code) async {
    final result = await _api.postMap(
      '/api/v1/account/mfa/recover',
      body: {'code': code},
    );
    invalidate();
    return boolean(result, 'recovered');
  }

  Future<void> disableMfa() async {
    await _api.postMap('/api/v1/account/mfa/disable');
    invalidate();
  }

  Future<NotificationData> notifications({int limit = 30}) async =>
      NotificationData.fromJson(
        await _api.getMap(
          '/api/v1/account/notifications',
          query: {'limit': limit},
        ),
      );

  Future<void> markNotificationRead(String id) async {
    await _api.postMap('/api/v1/account/notifications/$id/read');
    invalidate();
  }

  Future<void> markAllNotificationsRead() async {
    await _api.postMap('/api/v1/account/notifications/read-all');
    invalidate();
  }

  Future<PublicPaymentLinkData> publicLink(String codeOrSlug) async =>
      PublicPaymentLinkData.fromJson(
        await _api.getMap(
          codeOrSlug.contains('/')
              ? '/api/v1/public/payment-links/by-slug/${Uri.encodeComponent(codeOrSlug)}'
              : '/api/v1/public/payment-links/${Uri.encodeComponent(codeOrSlug)}',
          anonymous: true,
        ),
      );

  Future<FxQuoteData> quote(String code) async => FxQuoteData.fromJson(
        await _api.postMap(
          '/api/v1/public/fx/quotes',
          body: {'linkCode': code, 'targetCurrency': 'NGN'},
          anonymous: true,
        ),
      );

  Future<CheckoutData> initializeCheckout(
    String code, {
    required String email,
    String? name,
    String? phone,
    required String fxQuoteId,
    required Map<String, dynamic> answers,
    String? idempotencyKey,
  }) async {
    final result = await _api.postMap(
      '/api/v1/public/payment-links/${Uri.encodeComponent(code)}/checkout',
      body: {
        'email': email,
        if (name != null && name.isNotEmpty) 'name': name,
        if (phone != null && phone.isNotEmpty) 'phone': phone,
        'currency': 'NGN',
        'fxQuoteId': fxQuoteId,
        'customFields': answers,
        'uploads': <String, dynamic>{},
      },
      anonymous: true,
      idempotent: true,
      idempotencyKey: idempotencyKey,
    );
    return CheckoutData.fromJson(result);
  }

  Future<PaymentStatusData> paymentStatus(String reference) async =>
      PaymentStatusData.fromJson(
        await _api.getMap(
          '/api/v1/public/payments/${Uri.encodeComponent(reference)}',
          anonymous: true,
        ),
      );

  Future<PaymentStatusData> verifyPayment(String reference) async =>
      PaymentStatusData.fromJson(
        await _api.postMap(
          '/api/v1/public/payments/${Uri.encodeComponent(reference)}/verify',
          body: <String, dynamic>{},
          anonymous: true,
        ),
      );

  Future<DownloadedFile> receipt(String reference) => _api.download(
        '/api/v1/public/payments/${Uri.encodeComponent(reference)}/receipt.pdf',
      );
}
