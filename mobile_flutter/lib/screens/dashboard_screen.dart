library shonax_app.screens;

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../core/api_client.dart';
import '../core/app_scope.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/common.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  String _range = 'daily';
  late Future<DashboardData> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<DashboardData> _load({bool force = false}) =>
      AppScope.of(context).repository.dashboard(range: _range, force: force);

  void _setRange(String range) {
    if (range == _range) return;
    setState(() {
      _range = range;
      _future = _load();
    });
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
          ResponsiveContainer(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const _WelcomeLine(),
                const SizedBox(height: 20),
                _RangeSwitcher(range: _range, onChanged: _setRange),
                const SizedBox(height: 16),
                FutureBuilder<DashboardData>(
                  future: _future,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState == ConnectionState.waiting &&
                        !snapshot.hasData) {
                      return const LoadingView(message: 'Loading your dashboard…');
                    }
                    if (snapshot.hasError) {
                      return ErrorView(
                        message: snapshot.error is ApiException
                            ? (snapshot.error! as ApiException).message
                            : 'Your dashboard could not be loaded.',
                        onRetry: () => setState(() => _future = _load(force: true)),
                      );
                    }
                    final data = snapshot.data;
                    if (data == null) return const SizedBox.shrink();
                    return _DashboardBody(data: data, range: _range);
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

class _WelcomeLine extends StatelessWidget {
  const _WelcomeLine();

  @override
  Widget build(BuildContext context) {
    final email = AppScope.of(context).auth.email ?? 'there';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Good to see you',
          style: TextStyle(fontSize: 13, color: Color(0xFF67736C)),
        ),
        const SizedBox(height: 4),
        Text(
          email,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontSize: 20,
            fontWeight: FontWeight.w800,
            color: ShonaxColors.emerald,
          ),
        ),
      ],
    );
  }
}

class _RangeSwitcher extends StatelessWidget {
  const _RangeSwitcher({required this.range, required this.onChanged});

  final String range;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return SegmentedButton<String>(
      segments: const [
        ButtonSegment(value: 'daily', label: Text('Daily')),
        ButtonSegment(value: 'weekly', label: Text('Weekly')),
        ButtonSegment(value: 'monthly', label: Text('Monthly')),
      ],
      selected: <String>{range},
      showSelectedIcon: false,
      onSelectionChanged: (values) => onChanged(values.first),
      style: ButtonStyle(
        backgroundColor: WidgetStateProperty.resolveWith<Color>((states) =>
            states.contains(WidgetState.selected)
                ? ShonaxColors.emerald
                : Colors.white),
        foregroundColor: WidgetStateProperty.resolveWith<Color>((states) =>
            states.contains(WidgetState.selected)
                ? Colors.white
                : ShonaxColors.emerald),
      ),
    );
  }
}

class _DashboardBody extends StatelessWidget {
  const _DashboardBody({required this.data, required this.range});

  final DashboardData data;
  final String range;

  @override
  Widget build(BuildContext context) {
    final summary = data.summary;
    final payout = (data.payouts ?? const <PayoutTotalData>[]).isEmpty
        ? null
        : (data.payouts ?? const <PayoutTotalData>[]).first;
    final series = data.series[range] ?? const <RevenuePointData>[];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LayoutBuilder(
          builder: (context, constraints) {
            final crossAxisCount = constraints.maxWidth >= 620 ? 4 : 2;
            return GridView.count(
              crossAxisCount: crossAxisCount,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 1.35,
              children: [
                MetricCard(
                  label: 'Available revenue',
                  value: MoneyFormat.minor(summary.revenueMinor, summary.currency, compact: true),
                  icon: Icons.account_balance_wallet_outlined,
                ),
                MetricCard(
                  label: 'Successful payments',
                  value: '${summary.successfulCount}',
                  icon: Icons.check_circle_outline,
                  tone: ShonaxColors.success,
                ),
                MetricCard(
                  label: 'Pending payments',
                  value: '${summary.pendingCount}',
                  icon: Icons.schedule_outlined,
                  tone: ShonaxColors.warning,
                ),
                MetricCard(
                  label: 'Failed payments',
                  value: '${summary.failedCount}',
                  icon: Icons.error_outline,
                  tone: ShonaxColors.danger,
                ),
              ],
            );
          },
        ),
        const SizedBox(height: 24),
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: ShonaxColors.line),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SectionTitle(
                title: 'Revenue history',
                subtitle: '${statusLabel(range)} view · amounts from your dashboard',
              ),
              const SizedBox(height: 18),
              RevenueBars(points: series, currency: summary.currency),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: ShonaxColors.emerald,
            borderRadius: BorderRadius.circular(20),
          ),
          child: Row(
            children: [
              const Icon(Icons.account_balance_outlined, color: Colors.white, size: 26),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Payout summary',
                      style: TextStyle(fontSize: 13, color: Color(0xCCFFFFFF)),
                    ),
                    const SizedBox(height: 5),
                    Text(
                      payout == null
                          ? 'No settlement records yet'
                          : '${MoneyFormat.minor(payout.amountMinor, payout.currency)} · ${statusLabel(payout.status)}',
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                        color: Colors.white,
                      ),
                    ),
                  ],
                ),
              ),
              TextButton(
                onPressed: () => Navigator.of(context).pushNamed('/payouts'),
                style: TextButton.styleFrom(foregroundColor: Colors.white),
                child: const Text('View'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 24),
        SectionTitle(
          title: 'Recent payments',
          action: TextButton(
            onPressed: () => Navigator.pushNamed(context, '/payments'),
            child: const Text('See all'),
          ),
        ),
        const SizedBox(height: 10),
        if (data.transactions.isEmpty)
          const EmptyView(
            title: 'No payments yet',
            message: 'Payments received through your links will appear here.',
            icon: Icons.payments_outlined,
          )
        else
          ...data.transactions.take(5).map(
                (item) => _TransactionRow(item: item, currency: summary.currency),
              ),
        const SizedBox(height: 20),
      ],
    );
  }
}

class _TransactionRow extends StatelessWidget {
  const _TransactionRow({required this.item, required this.currency});

  final TransactionItem item;
  final String currency;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: ShonaxColors.line),
        ),
        child: InkWell(
          onTap: () => Navigator.of(context).pushNamed(
            '/transactions/${item.id}',
            arguments: item,
          ),
          borderRadius: BorderRadius.circular(16),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: const BoxDecoration(
                  color: ShonaxColors.emeraldSoft,
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.person_outline, size: 18, color: ShonaxColors.emerald),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.customerName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      DateFormatX.medium(item.createdAt),
                      style: const TextStyle(fontSize: 11.5, color: Color(0xFF67736C)),
                    ),
                  ],
                ),
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    MoneyFormat.minor(item.displayedMerchantMinor, item.currency),
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: ShonaxColors.emeraldStrong,
                    ),
                  ),
                  const SizedBox(height: 4),
                  StatusChip(status: item.status),
                ],
              ),
            ],
          ),
        ),
      );
}

class RevenueBars extends StatelessWidget {
  const RevenueBars({super.key, required this.points, required this.currency});

  final List<RevenuePointData> points;
  final String currency;

  @override
  Widget build(BuildContext context) {
    if (points.isEmpty) {
      return const EmptyView(
        title: 'No revenue history',
        message: 'Collected payments will build your chart automatically.',
        icon: Icons.bar_chart_rounded,
      );
    }
    final shown = points.length > 12
        ? points.sublist(points.length - 12)
        : points;
    final max = shown.fold<int>(
      1,
      (previous, point) => point.amountMinor > previous ? point.amountMinor : previous,
    );

    return SizedBox(
      height: 150,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: shown.map((point) {
          final ratio = point.amountMinor / max;
          final height = (102 * ratio).clamp(4.0, 102.0);
          return Expanded(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 2),
              child: Semantics(
                label: '${MoneyFormat.minor(point.amountMinor, currency)} on ${DateFormatX.short(point.periodStart)}',
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    FittedBox(
                      child: Text(
                        ratio > 0.25 ? MoneyFormat.minor(point.amountMinor, currency, compact: true) : '',
                        style: const TextStyle(fontSize: 9, color: Color(0xFF67736C)),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Container(
                      height: height,
                      decoration: BoxDecoration(
                        color: ShonaxColors.emerald.withValues(alpha: 0.16 + ratio * 0.6),
                        borderRadius: const BorderRadius.vertical(top: Radius.circular(6)),
                      ),
                    ),
                    const SizedBox(height: 7),
                    Text(
                      point.periodStart == null
                          ? ''
                          : DateFormat.MMMd().format(point.periodStart!.toLocal()),
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 8.5, color: Color(0xFF7A857E)),
                    ),
                  ],
                ),
              ),
            ),
          );
        }).toList(),
      ),
    );
  }
}
