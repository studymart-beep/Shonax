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

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  /// Keeps the payout card and summaries current while the tab stays open.
  static const _liveRefreshInterval = Duration(seconds: 30);

  late Future<DashboardData> _future;
  DashboardData? _lastData;
  Timer? _liveTimer;
  bool _initialized = false;
  int _unread = 0;

  @override
  void initState() {
    super.initState();
  }

  @override
  void dispose() {
    _liveTimer?.cancel();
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
      AppScope.of(context).repository.notifications().then((data) {
        if (mounted) setState(() => _unread = data.unreadCount);
      }).catchError((_) {});
    }
  }

  /// Background refresh that keeps the last confirmed data visible when the
  /// request fails, so an open dashboard never regresses to an error state.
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
      // Keep the previous data.
    }
  }

  Future<DashboardData> _load({bool force = false}) =>
      AppScope.of(context).repository.dashboard(force: force);

  String get _displayName {
    final service = AppScope.of(context).auth;
    final metaName = service.user?.userMetadata?['full_name']?.toString().trim();
    if (metaName != null && metaName.isNotEmpty) return metaName;
    return service.email ?? 'there';
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: () async {
        final future = _load(force: true);
        setState(() => _future = future);
        await future;
      },
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          AppHeader(
            displayName: _displayName,
            unreadCount: _unread,
            showProfile: false,
            onNotifications: () => Navigator.of(context).pushNamed('/settings/notifications'),
            onProfile: () => Navigator.of(context).pushNamed('/settings/profile'),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Welcome back,\n$_displayName!',
                  style: const TextStyle(
                    fontSize: 22,
                    height: 1.25,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.5,
                    color: ShonaxColors.charcoal,
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  'Manage your payments and links with ease.',
                  style: TextStyle(fontSize: 13, color: Color(0xFF67736C)),
                ),
                const SizedBox(height: 20),
                FutureBuilder<DashboardData>(
                  future: _future,
                  builder: (context, snapshot) {
                    // Polls replace the future; keep the last confirmed data
                    // on screen instead of flashing a spinner.
                    final data = snapshot.data ??
                        (snapshot.hasError ? null : _lastData);
                    if (data != null) return _DashboardBody(data: data);
                    if (snapshot.connectionState == ConnectionState.waiting) {
                      return const LoadingView(message: 'Loading your dashboard…');
                    }
                    return ErrorView(
                      message: snapshot.error is ApiException
                          ? (snapshot.error! as ApiException).message
                          : 'Your dashboard could not be loaded.',
                      onRetry: () => setState(() => _future = _load(force: true)),
                    );
                  },
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _DashboardBody extends StatelessWidget {
  const _DashboardBody({required this.data});

  final DashboardData data;

  @override
  Widget build(BuildContext context) {
    final summary = data.summary;
    // Settled payouts come from the backend; nothing is invented here.
    final settled = (data.payouts ?? const <PayoutTotalData>[])
        .where((p) => const <String>{'paid', 'completed', 'successful'}.contains(p.status))
        .fold<int>(0, (sum, p) => sum + p.amountMinor);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: ShonaxColors.emerald,
            borderRadius: BorderRadius.circular(20),
          ),
          child: Row(
            children: [
              const Icon(Icons.account_balance_wallet_outlined,
                  color: Colors.white, size: 30),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Available Balance',
                      style: TextStyle(fontSize: 13, color: Color(0xCCFFFFFF)),
                    ),
                    const SizedBox(height: 6),
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.centerLeft,
                      child: Text(
                        MoneyFormat.minor(summary.revenueMinor, summary.currency),
                        style: const TextStyle(
                          fontSize: 26,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Column(
                children: [
                  const Icon(Icons.trending_up_rounded, color: Color(0xFF7FD8A0)),
                  const SizedBox(height: 4),
                  const Text(
                    'Total Earnings',
                    style: TextStyle(fontSize: 11, color: Color(0xCCFFFFFF)),
                  ),
                  Text(
                    MoneyFormat.minor(settled, summary.currency),
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 18),
        Row(
          children: [
            Expanded(
              child: _QuickAction(
                icon: Icons.link_rounded,
                label: 'Create\nPayment Link',
                onTap: () => Navigator.of(context).pushNamed('/links/new'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _QuickAction(
                icon: Icons.bar_chart_rounded,
                label: 'View\nAnalytics',
                onTap: () => Navigator.of(context).pushNamed('/reports'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: _QuickAction(
                icon: Icons.receipt_long_outlined,
                label: 'View\nPayments',
                onTap: () => Navigator.of(context).pushNamed('/payments'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _QuickAction(
                icon: Icons.account_balance_outlined,
                label: 'Payouts',
                onTap: () => Navigator.of(context).pushNamed('/payouts'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _QuickAction(
                icon: Icons.settings_outlined,
                label: 'Settings',
                onTap: () => Navigator.of(context).pushNamed('/settings/profile'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 24),
        Row(
          children: [
            const Icon(Icons.history_rounded, color: ShonaxColors.emerald, size: 22),
            const SizedBox(width: 8),
            const Text(
              'Recent Activity',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w800,
                color: ShonaxColors.emerald,
              ),
            ),
            const Spacer(),
            TextButton(
              onPressed: () => Navigator.of(context).pushNamed('/payments'),
              child: const Row(
                children: [
                  Text('See All', style: TextStyle(color: ShonaxColors.orange)),
                  Icon(Icons.arrow_forward_rounded,
                      size: 16, color: ShonaxColors.orange),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        if (data.transactions.isEmpty)
          const EmptyView(
            title: 'No payments yet',
            message: 'Payments received through your links will appear here.',
            icon: Icons.payments_outlined,
          )
        else
          ...data.transactions.take(5).map(
                (item) => _ActivityTile(item: item, currency: summary.currency),
              ),
        const SizedBox(height: 24),
      ],
    );
  }
}

class _QuickAction extends StatelessWidget {
  const _QuickAction({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          height: 104,
          padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: ShonaxColors.line),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, color: ShonaxColors.emerald, size: 26),
              const SizedBox(height: 8),
              Text(
                label,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: ShonaxColors.charcoal,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ActivityTile extends StatelessWidget {
  const _ActivityTile({required this.item, required this.currency});

  final TransactionItem item;
  final String currency;

  @override
  Widget build(BuildContext context) {
    final success = item.status == 'successful';
    final pending = const <String>{'pending', 'processing', 'requires_action'}
        .contains(item.status);
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: ShonaxColors.line),
      ),
      child: Row(
        children: [
          CircleAvatar(
            backgroundColor: success
                ? ShonaxColors.success
                : pending
                    ? ShonaxColors.orange
                    : ShonaxColors.danger,
            child: Icon(
              success
                  ? Icons.check_rounded
                  : pending
                      ? Icons.hourglass_top_rounded
                      : Icons.close_rounded,
              color: Colors.white,
              size: 18,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  success
                      ? 'Payment Successful'
                      : pending
                          ? 'Payment Pending'
                          : 'Payment Failed',
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: ShonaxColors.charcoal,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  '${MoneyFormat.minor(item.displayedMerchantMinor, currency)} • ${DateFormatX.medium(item.createdAt)}',
                  style: const TextStyle(fontSize: 11.5, color: Color(0xFF67736C)),
                ),
              ],
            ),
          ),
          StatusChip(status: item.status),
        ],
      ),
    );
  }
}
