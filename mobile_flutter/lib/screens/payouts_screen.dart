library shonax_app.screens;

import 'dart:async';

import 'package:flutter/material.dart';

import '../core/api_client.dart';
import '../core/app_scope.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/app_chrome.dart';
import '../widgets/common.dart';

/// Read-only settlement view. Initiating, reversing or editing payouts is a
/// backend concern; the app never moves money.
class PayoutsScreen extends StatefulWidget {
  const PayoutsScreen({super.key});

  @override
  State<PayoutsScreen> createState() => _PayoutsScreenState();
}

class _PayoutsScreenState extends State<PayoutsScreen> {
  /// Backend settlement confirmations propagate within this window without
  /// the merchant refreshing or signing in again.
  static const _liveRefreshInterval = Duration(seconds: 30);

  late Future<_PayoutSnapshot> _future;
  _PayoutSnapshot? _lastData;
  Timer? _liveTimer;
  final _search = TextEditingController();
  String _query = '';
  bool _initialized = false;

  @override
  void initState() {
    super.initState();
  }

  @override
  void dispose() {
    _liveTimer?.cancel();
    _search.dispose();
    super.dispose();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initialized) {
      _future = _load();
      _initialized = true;
      _liveTimer ??= Timer.periodic(
        _liveRefreshInterval,
        (_) => _silentRefresh(),
      );
    }
  }

  /// Background refresh that never replaces good data with a spinner or a
  /// transient error. A failed poll simply keeps the last confirmed view.
  Future<void> _silentRefresh() async {
    if (!mounted) return;
    try {
      final data = await _load(force: true);
      if (!mounted) return;
      setState(() {
        _lastData = data;
        _future = Future.value(data);
      });
    } catch (_) {
      // Keep the previous snapshot visible.
    }
  }

  Future<_PayoutSnapshot> _load({bool force = false}) async {
    final repository = AppScope.of(context).repository;
    // The history must still render when only the aggregate totals fail, so
    // that request is allowed to degrade to "unavailable" instead of failing
    // the whole screen.
    final payoutsFuture = repository.payouts(force: force);
    List<PayoutTotalData>? totals;
    try {
      totals = await repository.payoutTotals(force: force);
    } catch (_) {
      totals = null;
    }
    final payouts = (await payoutsFuture).data;
    return _PayoutSnapshot(totals: totals, payouts: payouts);
  }

  Future<void> _refresh() async {
    final future = _load(force: true);
    setState(() => _future = future);
    await future;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: ShonaxPageHeader(
        actions: [
          Material(
            color: Colors.white,
            shape: const CircleBorder(),
            child: InkWell(
              customBorder: const CircleBorder(),
              onTap: _refresh,
              child: const SizedBox(
                width: 40,
                height: 40,
                child: Icon(
                  Icons.refresh_rounded,
                  color: ShonaxColors.emerald,
                  size: 20,
                ),
              ),
            ),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            ResponsiveContainer(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const FeatureBanner(
                    icon: Icons.history_rounded,
                    title: 'View Payout History',
                    subtitle: 'See your past payout transactions.',
                    decorated: true,
                  ),
                  const SizedBox(height: 16),
                  FutureBuilder<_PayoutSnapshot>(
                    future: _future,
                    builder: (context, snapshot) {
                      // While a background poll is in flight, keep showing the
                      // last confirmed data instead of a loading flash.
                      final data = snapshot.data ??
                          (snapshot.hasError ? null : _lastData);
                      if (data != null) {
                        return _PayoutHistory(
                          data: data,
                          query: _query,
                          search: _search,
                          onQueryChanged: (value) => setState(
                            () => _query = value.trim().toLowerCase(),
                          ),
                        );
                      }
                      if (snapshot.connectionState ==
                          ConnectionState.waiting) {
                        return const LoadingView(
                          message: 'Loading payout history…',
                        );
                      }
                      return ErrorView(
                        message: snapshot.error is ApiException
                            ? (snapshot.error! as ApiException).message
                            : 'Payout records could not be loaded.',
                        onRetry: () =>
                            setState(() => _future = _load(force: true)),
                      );
                    },
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _PayoutSnapshot {
  const _PayoutSnapshot({required this.totals, required this.payouts});

  /// Null when the aggregate is unavailable, never an empty "zero" list.
  final List<PayoutTotalData>? totals;
  final List<PayoutItem> payouts;
}

class _Summary {
  const _Summary({
    this.total,
    this.successful,
    this.pending,
    this.failed,
    this.successfulCount = 0,
    this.pendingCount = 0,
    this.failedCount = 0,
    this.processingCount = 0,
    this.cancelledCount = 0,
    this.otherCurrencies = const [],
  });

  final int? total;
  final int? successful;
  final int? pending;
  final int? failed;
  final int successfulCount;
  final int pendingCount;
  final int failedCount;
  final int processingCount;
  final int cancelledCount;
  final List<String> otherCurrencies;

  /// Same arithmetic as the reference: the headline is successful + pending
  /// (processing included), while failed and cancelled are never counted.
  factory _Summary.from(List<PayoutTotalData>? totals, String currency) {
    if (totals == null) return const _Summary();

    final rows = totals.where((row) => row.currency == currency);
    int amount(Set<String> statuses) => rows
        .where((row) => statuses.contains(row.status))
        .fold(0, (sum, row) => sum + row.amountMinor);
    int count(Set<String> statuses) => rows
        .where((row) => statuses.contains(row.status))
        .fold(0, (sum, row) => sum + row.count);

    final successful = amount(const {'paid'});
    final pending = amount(const {'pending', 'processing'});
    final others = totals
        .map((row) => row.currency)
        .where((code) => code != currency)
        .toSet()
        .toList();

    return _Summary(
      total: successful + pending,
      successful: successful,
      pending: pending,
      failed: amount(const {'failed'}),
      successfulCount: count(const {'paid'}),
      pendingCount: count(const {'pending', 'processing'}),
      failedCount: count(const {'failed'}),
      processingCount: count(const {'processing'}),
      cancelledCount: count(const {'cancelled'}),
      otherCurrencies: others,
    );
  }
}

String _displayCurrency(
  List<PayoutTotalData>? totals,
  List<PayoutItem> payouts,
) {
  if (totals != null && totals.isNotEmpty) {
    for (final row in totals) {
      if (row.currency.toUpperCase() == 'NGN') return row.currency;
    }
    return totals.first.currency;
  }
  if (payouts.isNotEmpty) return payouts.first.currency;
  return 'NGN';
}

bool _matchesQuery(PayoutItem payout, String query) {
  if (query.isEmpty) return true;
  final searchable = <String>[
    payout.reference,
    payout.status,
    statusLabel(payout.status),
    payout.bankName ?? '',
    payout.accountName ?? '',
    payout.maskedAccountNumber ?? '',
    MoneyFormat.minor(payout.amountMinor, payout.currency),
  ].join(' ').toLowerCase();
  return searchable.contains(query);
}

class _PayoutHistory extends StatelessWidget {
  const _PayoutHistory({
    required this.data,
    required this.query,
    required this.search,
    required this.onQueryChanged,
  });

  final _PayoutSnapshot data;
  final String query;
  final TextEditingController search;
  final ValueChanged<String> onQueryChanged;

  @override
  Widget build(BuildContext context) {
    final currency = _displayCurrency(data.totals, data.payouts);
    final summary = _Summary.from(data.totals, currency);
    final visible = data.payouts.where((p) => _matchesQuery(p, query)).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _SummaryGrid(summary: summary, currency: currency),
        if (data.totals == null) ...[
          const SizedBox(height: 8),
          const Text(
            'Payout totals are temporarily unavailable. Your history below is still shown.',
            style: TextStyle(fontSize: 11, height: 1.4, color: Color(0xFF7A857E)),
          ),
        ],
        if (summary.otherCurrencies.isNotEmpty) ...[
          const SizedBox(height: 8),
          Text(
            'Showing ${currency.toUpperCase()} totals only. Currencies are never added together.',
            style: const TextStyle(
              fontSize: 11,
              height: 1.4,
              color: Color(0xFF7A857E),
            ),
          ),
        ],
        if (summary.cancelledCount > 0) ...[
          const SizedBox(height: 8),
          Text(
            '${summary.cancelledCount} cancelled payout${summary.cancelledCount == 1 ? ' is' : 's are'} not included in these totals.',
            style: const TextStyle(
              fontSize: 11,
              height: 1.4,
              color: Color(0xFF7A857E),
            ),
          ),
        ],
        if (data.payouts.isNotEmpty || query.isNotEmpty) ...[
          const SizedBox(height: 16),
          _SearchField(controller: search, onChanged: onQueryChanged),
        ],
        const SizedBox(height: 16),
        if (data.payouts.isEmpty)
          const EmptyView(
            title: 'No payouts yet',
            message:
                'Settlement records appear here after verified collections are settled to your bank account.',
            icon: Icons.account_balance_wallet_outlined,
          )
        else if (visible.isEmpty)
          EmptyView(
            title: 'No payouts match',
            message: 'Try a different search term.',
            icon: Icons.search_off_rounded,
            action: TextButton(
              onPressed: () {
                search.clear();
                onQueryChanged('');
              },
              child: const Text('Clear search'),
            ),
          )
        else
          ...visible.map((payout) => _PayoutTile(payout: payout)),
        const SizedBox(height: 18),
        const InfoBanner(
          message: 'Payouts are processed within 1–3 business days.',
        ),
      ],
    );
  }
}

class _SummaryGrid extends StatelessWidget {
  const _SummaryGrid({required this.summary, required this.currency});

  final _Summary summary;
  final String currency;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Row(
          children: [
            Expanded(
              child: _SummaryCard(
                label: 'Total Paid',
                amountMinor: summary.total,
                caption: 'Successful + pending',
                icon: Icons.account_balance_wallet_outlined,
                background: const Color(0xFFE8F5EC),
                iconBackground: const Color(0xFFCFEBD8),
                iconColor: const Color(0xFF1B7A43),
                currency: currency,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _SummaryCard(
                label: 'Successful',
                amountMinor: summary.successful,
                caption: '${summary.successfulCount} payouts',
                icon: Icons.check_rounded,
                background: const Color(0xFFE8F5EC),
                iconBackground: const Color(0xFF1F9D55),
                iconColor: Colors.white,
                currency: currency,
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: _SummaryCard(
                label: 'Pending',
                amountMinor: summary.pending,
                caption: summary.processingCount > 0
                    ? '${summary.pendingCount} payouts · includes processing'
                    : '${summary.pendingCount} payouts',
                icon: Icons.schedule_rounded,
                background: const Color(0xFFFDF3E2),
                iconBackground: const Color(0xFFF5A623),
                iconColor: Colors.white,
                currency: currency,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _SummaryCard(
                label: 'Failed',
                amountMinor: summary.failed,
                caption: '${summary.failedCount} payouts',
                icon: Icons.close_rounded,
                background: const Color(0xFFFDECEC),
                iconBackground: const Color(0xFFE5484D),
                iconColor: Colors.white,
                currency: currency,
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _SummaryCard extends StatelessWidget {
  const _SummaryCard({
    required this.label,
    required this.amountMinor,
    required this.caption,
    required this.icon,
    required this.background,
    required this.iconBackground,
    required this.iconColor,
    required this.currency,
  });

  final String label;
  final int? amountMinor;
  final String caption;
  final IconData icon;
  final Color background;
  final Color iconBackground;
  final Color iconColor;
  final String currency;

  @override
  Widget build(BuildContext context) {
    final value = amountMinor == null
        ? 'Unavailable'
        : MoneyFormat.minor(amountMinor!, currency);

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(
              color: iconBackground,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, size: 18, color: iconColor),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: Color(0xFF66726B),
                  ),
                ),
                const SizedBox(height: 3),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: Text(
                    value,
                    maxLines: 1,
                    style: const TextStyle(
                      fontSize: 14.5,
                      fontWeight: FontWeight.w800,
                      color: ShonaxColors.charcoal,
                      letterSpacing: -0.2,
                    ),
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  caption,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 9.5,
                    height: 1.3,
                    color: Color(0xFF7A857E),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SearchField extends StatelessWidget {
  const _SearchField({required this.controller, required this.onChanged});

  final TextEditingController controller;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return TextField(
      controller: controller,
      onChanged: onChanged,
      textInputAction: TextInputAction.search,
      decoration: InputDecoration(
        hintText: 'Search transactions...',
        prefixIcon: const Icon(Icons.search_rounded, size: 22),
        isDense: true,
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(999),
          borderSide: const BorderSide(color: ShonaxColors.line),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(999),
          borderSide: const BorderSide(color: ShonaxColors.line),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(999),
          borderSide:
              const BorderSide(color: ShonaxColors.emerald, width: 1.5),
        ),
      ),
    );
  }
}

class _PayoutStatusIcon extends StatelessWidget {
  const _PayoutStatusIcon({required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final (Color background, IconData icon) = switch (status) {
      'paid' || 'completed' || 'successful' => (
          const Color(0xFF1F9D55),
          Icons.check_rounded,
        ),
      'pending' => (const Color(0xFFF5A623), Icons.schedule_rounded),
      'processing' => (const Color(0xFFF5A623), Icons.sync_rounded),
      'failed' => (const Color(0xFFE5484D), Icons.close_rounded),
      'cancelled' => (const Color(0xFF8A948E), Icons.remove_rounded),
      _ => (ShonaxColors.mist, Icons.account_balance_wallet_outlined),
    };

    return Container(
      width: 36,
      height: 36,
      decoration: BoxDecoration(color: background, shape: BoxShape.circle),
      child: Icon(icon, size: 19, color: Colors.white),
    );
  }
}

class _PayoutTile extends StatelessWidget {
  const _PayoutTile({required this.payout});

  final PayoutItem payout;

  void _showDetails(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetContext) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  _PayoutStatusIcon(status: payout.status),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      MoneyFormat.minor(payout.amountMinor, payout.currency),
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                        color: ShonaxColors.emeraldStrong,
                      ),
                    ),
                  ),
                  StatusChip(status: payout.status),
                ],
              ),
              const Divider(height: 26),
              InfoRow(label: 'Reference', value: payout.reference),
              InfoRow(label: 'Status', value: statusLabel(payout.status)),
              InfoRow(
                label: 'Destination',
                value: payout.bankName != null
                    ? '${payout.bankName} · ${payout.maskedAccountNumber ?? ''}'
                    : payout.destinationRecorded
                        ? 'Not connected'
                        : 'Not recorded',
              ),
              if (payout.accountName != null)
                InfoRow(label: 'Account name', value: payout.accountName!),
              InfoRow(label: 'Created', value: DateFormatX.medium(payout.createdAt)),
              InfoRow(label: 'Updated', value: DateFormatX.medium(payout.updatedAt)),
              const SizedBox(height: 8),
              const Text(
                'Read-only settlement record. Contact SHONAX support if something looks wrong.',
                style: TextStyle(
                  fontSize: 11.5,
                  height: 1.5,
                  color: Color(0xFF7A857E),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: ShonaxColors.line),
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: () => _showDetails(context),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
            child: Row(
              children: [
                _PayoutStatusIcon(status: payout.status),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        MoneyFormat.minor(payout.amountMinor, payout.currency),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w800,
                          color: ShonaxColors.emeraldStrong,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        DateFormatX.medium(payout.updatedAt ?? payout.createdAt),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 10.5,
                          color: Color(0xFF7A857E),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 6),
                StatusChip(status: payout.status),
                const Icon(
                  Icons.chevron_right_rounded,
                  size: 18,
                  color: Color(0xFF8A948E),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
