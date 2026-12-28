library shonax_app.screens;

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../core/api_client.dart';
import '../core/app_scope.dart';
import '../core/file_share.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/app_chrome.dart';
import '../widgets/common.dart';
import 'auth_screens.dart';

const _statusOptions = <(String, String)>[
  ('pending', 'Pending'),
  ('processing', 'Processing'),
  ('requires_action', 'Requires action'),
  ('successful', 'Successful'),
  ('failed', 'Failed'),
  ('cancelled', 'Cancelled'),
  ('refunded', 'Refunded'),
  ('partially_refunded', 'Partially refunded'),
  ('disputed', 'Disputed'),
];

const _columnOptions = <(String, String)>[
  ('reference', 'Payment reference'),
  ('status', 'Payment status'),
  ('amount', 'Amount paid'),
  ('currency', 'Currency'),
  ('refundedAmount', 'Refunded amount'),
  ('netAmount', 'Net amount'),
  ('commission', 'SHONAX commission'),
  ('createdAt', 'Payment date'),
  ('verifiedAt', 'Verified date'),
  ('paymentMethod', 'Payment method'),
];

const _defaultColumns = <String>[
  'reference',
  'status',
  'amount',
  'currency',
  'commission',
  'createdAt',
];

class ReportsScreen extends StatefulWidget {
  const ReportsScreen({super.key});

  @override
  State<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends State<ReportsScreen> {
  DateTimeRange _range = DateTimeRange(
    start: DateTime.now().subtract(const Duration(days: 30)),
    end: DateTime.now(),
  );
  late Future<ReportSummaryData> _summary;
  late Future<List<PaymentLinkItem>> _links;
  late Future<(int, int)> _counts;
  late Future<DashboardData> _trend;
  int _periodDays = 30;
  String _periodLabel = 'Last 30 Days';
  String? _selectedLinkId;
  String _format = 'pdf';
  Set<String> _statuses = const <String>{'successful'};
  Set<String> _columns = _defaultColumns.toSet();
  Set<String> _customerFields = <String>{};
  bool _busy = false;
  String? _error;

  bool _initialized = false;

  @override
  void initState() {
    super.initState();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initialized) {
      _summary = _loadSummary();
      _links = _loadLinks();
      _counts = _loadCounts();
      _trend = _loadTrend();
      _initialized = true;
    }
  }

  Future<ReportSummaryData> _loadSummary({bool force = false}) =>
      AppScope.of(context).repository.reportSummary(
            from: _range.start,
            to: _range.end,
            force: force,
          );

  Future<List<PaymentLinkItem>> _loadLinks({bool force = false}) async {
    final response = await AppScope.of(context)
        .repository
        .paymentLinks(force: force);
    return response.data;
  }

  String get _trendRangeKey =>
      _periodDays <= 90 ? 'daily' : _periodDays <= 180 ? 'weekly' : 'monthly';

  /// Genuine per-period pending/failed totals from the transactions
  /// endpoint (status + date filters, page total). Never estimated.
  Future<(int, int)> _loadCounts() async {
    final repository = AppScope.of(context).repository;
    final pending = await repository.transactions(
      status: 'pending',
      from: _range.start,
      to: _range.end,
      force: true,
    );
    final failed = await repository.transactions(
      status: 'failed',
      from: _range.start,
      to: _range.end,
      force: true,
    );
    return (pending.page?.total ?? 0, failed.page?.total ?? 0);
  }

  Future<DashboardData> _loadTrend() => AppScope.of(context)
      .repository
      .dashboard(range: _trendRangeKey, force: true);

  void _selectPeriod(int days, String label) {
    final now = DateTime.now();
    final end = DateTime(now.year, now.month, now.day, 23, 59, 59);
    setState(() {
      _periodDays = days;
      _periodLabel = label;
      _range = DateTimeRange(
        start: end.subtract(Duration(days: days - 1)),
        end: end,
      );
      _summary = _loadSummary(force: true);
      _counts = _loadCounts();
      _trend = _loadTrend();
    });
  }

  void _reloadAll() {
    setState(() {
      _summary = _loadSummary(force: true);
      _counts = _loadCounts();
      _trend = _loadTrend();
    });
  }

  Future<void> _pickRange() async {
    final picked = await showDateRangePicker(
      context: context,
      firstDate: DateTime.now().subtract(const Duration(days: 365 * 3)),
      lastDate: DateTime.now(),
      initialDateRange: _range,
      helpText: 'Choose report period',
    );
    if (picked == null) return;
    final start = DateTime(picked.start.year, picked.start.month, picked.start.day);
    final end = DateTime(
      picked.end.year,
      picked.end.month,
      picked.end.day,
      23,
      59,
      59,
    );
    setState(() {
      _range = DateTimeRange(start: start, end: end);
      _periodLabel = 'Custom Range';
      _summary = _loadSummary(force: true);
      _counts = _loadCounts();
      _trend = _loadTrend();
    });
  }

  void _selectLink(PaymentLinkItem link) {
    final fields = <String>{};
    if (link.collectName) fields.add('customer.name');
    if (link.collectEmail) fields.add('customer.email');
    if (link.collectPhone) fields.add('customer.phone');
    for (final field in link.customFields) {
      fields.add('custom.${field.id}');
    }
    setState(() {
      _selectedLinkId = link.id;
      _customerFields = fields;
    });
  }

  String _fieldLabel(String id) => switch (id) {
        'customer.name' => 'Full name',
        'customer.email' => 'Email address',
        'customer.phone' => 'Phone number',
        _ => id.startsWith('custom.') ? id.substring(7) : id,
      };

  void _notify(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _downloadCsv() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final file = await AppScope.of(context).repository.transactionCsv(
            from: _range.start,
            to: _range.end,
          );
      await shareDownloadedFile(file, subject: 'SHONAX transaction report');
      _notify('Transaction report ready to share.');
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _downloadLinkReport() async {
    if (_selectedLinkId == null) {
      _notify('Choose a payment link first.');
      return;
    }
    if (_statuses.isEmpty) {
      _notify('Select at least one payment status.');
      return;
    }
    if (_columns.isEmpty) {
      _notify('Select at least one transaction column.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final file = await AppScope.of(context).repository.linkReport(
            linkId: _selectedLinkId!,
            format: _format,
            statuses: _statuses.toList(),
            customerFields: _customerFields.toList(),
            transactionColumns: _columns.toList(),
          );
      await shareDownloadedFile(file, subject: 'SHONAX payment link report');
      _notify('Payment link report ready to share.');
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: SubPageHeader(
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () {
              _reloadAll();
              setState(() => _links = _loadLinks(force: true));
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          _reloadAll();
          setState(() => _links = _loadLinks(force: true));
          await _summary;
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            ResponsiveContainer(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const SizedBox(height: 16),
                  const FeatureBanner(
                    icon: Icons.bar_chart_rounded,
                    title: 'Analytics',
                    subtitle: 'Track your payment performance.',
                    decorated: true,
                  ),
                  const SizedBox(height: 14),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        for (final period in const [
                          (30, 'Last 30 Days'),
                          (90, 'Last 90 Days'),
                          (180, 'Last 6 Months'),
                          (365, 'Last 1 Year'),
                        ])
                          Padding(
                            padding: const EdgeInsets.only(right: 8),
                            child: ChoiceChip(
                              label: Text(period.$2),
                              showCheckmark: false,
                              selectedColor: ShonaxColors.emerald,
                              labelStyle: TextStyle(
                                color: _periodLabel == period.$2
                                    ? Colors.white
                                    : ShonaxColors.charcoal,
                                fontWeight: FontWeight.w600,
                              ),
                              selected: _periodLabel == period.$2,
                              onSelected: (_) =>
                                  _selectPeriod(period.$1, period.$2),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  FutureBuilder<ReportSummaryData>(
                    future: _summary,
                    builder: (context, snapshot) {
                      if (snapshot.connectionState ==
                          ConnectionState.waiting) {
                        return const LoadingView(
                          message: 'Calculating analytics…',
                        );
                      }
                      if (snapshot.hasError || !snapshot.hasData) {
                        return ErrorView(
                          message: snapshot.error is ApiException
                              ? (snapshot.error! as ApiException).message
                              : 'Analytics are unavailable.',
                          onRetry: _reloadAll,
                        );
                      }
                      final summary = snapshot.data!;
                      return FutureBuilder<(int, int)>(
                        future: _counts,
                        builder: (context, countsSnapshot) {
                          final pending = countsSnapshot.data?.$1;
                          final failed = countsSnapshot.data?.$2;
                          return Column(
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: _AnalyticsMetric(
                                      icon: Icons.link_rounded,
                                      tone: ShonaxColors.emerald,
                                      value: MoneyFormat.minor(
                                        summary.grossMinor,
                                        summary.currency,
                                        compact: true,
                                      ),
                                      label: 'Total Revenue',
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: _AnalyticsMetric(
                                      icon: Icons.check_rounded,
                                      tone: ShonaxColors.success,
                                      value: '${summary.successfulCount}',
                                      label: 'Successful Payments',
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 10),
                              Row(
                                children: [
                                  Expanded(
                                    child: _AnalyticsMetric(
                                      icon: Icons.schedule_rounded,
                                      tone: ShonaxColors.orange,
                                      value: pending == null ? '—' : '$pending',
                                      label: 'Pending Payments',
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: _AnalyticsMetric(
                                      icon: Icons.close_rounded,
                                      tone: ShonaxColors.danger,
                                      value: failed == null ? '—' : '$failed',
                                      label: 'Failed Payments',
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          );
                        },
                      );
                    },
                  ),
                  const SizedBox(height: 14),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              const Icon(
                                Icons.bar_chart_rounded,
                                size: 19,
                                color: ShonaxColors.emerald,
                              ),
                              const SizedBox(width: 8),
                              const Text(
                                'Revenue Trend',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w700,
                                  color: ShonaxColors.emerald,
                                ),
                              ),
                              const Spacer(),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 5,
                                ),
                                decoration: BoxDecoration(
                                  color: ShonaxColors.emeraldSoft,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Text(
                                  _periodLabel,
                                  style: const TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w600,
                                    color: ShonaxColors.emeraldStrong,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          FutureBuilder<DashboardData>(
                            future: _trend,
                            builder: (context, snapshot) {
                              if (snapshot.connectionState ==
                                  ConnectionState.waiting) {
                                return const Padding(
                                  padding: EdgeInsets.symmetric(vertical: 28),
                                  child: Center(
                                    child: SizedBox(
                                      width: 22,
                                      height: 22,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    ),
                                  ),
                                );
                              }
                              if (snapshot.hasError || !snapshot.hasData) {
                                return const Padding(
                                  padding: EdgeInsets.symmetric(vertical: 20),
                                  child: Text(
                                    'Revenue trend is unavailable right now.',
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                      color: Color(0xFF67736C),
                                      fontSize: 12.5,
                                    ),
                                  ),
                                );
                              }
                              final points =
                                  (snapshot.data!.series[_trendRangeKey] ??
                                          const <RevenuePointData>[])
                                      .where(
                                        (point) =>
                                            point.periodStart == null ||
                                            (!point.periodStart!
                                                    .isBefore(_range.start) &&
                                                !point.periodStart!
                                                    .isAfter(_range.end)),
                                      )
                                      .toList();
                              if (points.isEmpty) {
                                return const Padding(
                                  padding: EdgeInsets.symmetric(vertical: 20),
                                  child: Text(
                                    'No revenue data for this period yet.',
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                      color: Color(0xFF67736C),
                                      fontSize: 12.5,
                                    ),
                                  ),
                                );
                              }
                              var maxMinor = 0;
                              var minMinor = points.first.amountMinor;
                              for (final point in points) {
                                if (point.amountMinor > maxMinor) {
                                  maxMinor = point.amountMinor;
                                }
                                if (point.amountMinor < minMinor) {
                                  minMinor = point.amountMinor;
                                }
                              }
                              return Column(
                                children: [
                                  SizedBox(
                                    height: 170,
                                    child: CustomPaint(
                                      painter: _RevenueTrendPainter(
                                        amounts: [
                                          for (final p in points) p.amountMinor,
                                        ],
                                        color: Theme.of(context)
                                            .colorScheme
                                            .primary,
                                      ),
                                      size: Size.infinite,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  Row(
                                    children: [
                                      Text(
                                        MoneyFormat.minor(
                                          minMinor,
                                          'NGN',
                                          compact: true,
                                        ),
                                        style: const TextStyle(
                                          fontSize: 11,
                                          color: Color(0xFF67736C),
                                        ),
                                      ),
                                      const Spacer(),
                                      Text(
                                        MoneyFormat.minor(
                                          maxMinor,
                                          'NGN',
                                          compact: true,
                                        ),
                                        style: const TextStyle(
                                          fontSize: 11,
                                          color: Color(0xFF67736C),
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              );
                            },
                          ),
                          const SizedBox(height: 10),
                          FutureBuilder<ReportSummaryData>(
                            future: _summary,
                            builder: (context, snapshot) {
                              if (!snapshot.hasData) {
                                return const SizedBox.shrink();
                              }
                              final summary = snapshot.data!;
                              return Text(
                                'Net after refunds: ${MoneyFormat.minor(summary.netMinor, summary.currency, compact: true)}'
                                ' · Refunded: ${MoneyFormat.minor(summary.refundedMinor, summary.currency, compact: true)}',
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  color: Color(0xFF67736C),
                                ),
                              );
                            },
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  const InfoBanner(
                    message:
                        'Figures are calculated from your payment records.',
                  ),
                  const SizedBox(height: 16),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const SectionTitle(
                            title: 'Reporting period',
                            subtitle: 'All figures come from backend records.',
                          ),
                          const SizedBox(height: 12),
                          OutlinedButton.icon(
                            onPressed: _pickRange,
                            icon: const Icon(Icons.date_range_rounded, size: 18),
                            label: Text(
                              '${DateFormat.yMMMd().format(_range.start)} — ${DateFormat.yMMMd().format(_range.end)}',
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  const SizedBox(height: 16),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const SectionTitle(
                            title: 'Merchant-wide CSV',
                            subtitle: 'Successful payments only, with merchant allocation.',
                          ),
                          const SizedBox(height: 12),
                          OutlinedButton.icon(
                            onPressed: _busy ? null : _downloadCsv,
                            icon: const Icon(Icons.file_download_outlined, size: 18),
                            label: Text(
                              _busy ? 'Preparing file…' : 'Download CSV',
                            ),
                          ),
                          const SizedBox(height: 8),
                          const Text(
                            'SHONAX commission is deliberately excluded from this export.',
                            style: TextStyle(fontSize: 11.5, color: Color(0xFF67736C)),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 20),
                  const SectionTitle(
                    title: 'Per-link PDF / XLSX',
                    subtitle: 'Choose a link, statuses, columns and customer fields.',
                  ),
                  const SizedBox(height: 12),
                  FutureBuilder<List<PaymentLinkItem>>(
                    future: _links,
                    builder: (context, snapshot) {
                      if (snapshot.connectionState == ConnectionState.waiting) {
                        return const LoadingView(message: 'Loading payment links…');
                      }
                      if (snapshot.hasError || !snapshot.hasData) {
                        return ErrorView(
                          message: 'Payment links could not be loaded.',
                          onRetry: () => setState(() => _links = _loadLinks(force: true)),
                        );
                      }
                      final links = snapshot.data!;
                      if (links.isEmpty) {
                        return const EmptyView(
                          title: 'No payment links',
                          message: 'Create a link before generating a per-link report.',
                          icon: Icons.link_off_rounded,
                        );
                      }
                      final selected = links.where(
                        (link) => link.id == _selectedLinkId,
                      ).firstOrNull;
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          DropdownButtonFormField<String>(
                            initialValue: _selectedLinkId,
                            decoration: const InputDecoration(
                              labelText: 'Payment link',
                              prefixIcon: Icon(Icons.link_rounded, size: 20),
                            ),
                            items: links
                                .map(
                                  (link) => DropdownMenuItem<String>(
                                    value: link.id,
                                    child: Text(
                                      link.title,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                )
                                .toList(),
                            onChanged: (value) {
                              final link = links.where((l) => l.id == value).firstOrNull;
                              if (link != null) _selectLink(link);
                            },
                          ),
                          if (selected != null) ...[
                            const SizedBox(height: 16),
                            const Text(
                              'Payment statuses',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: ShonaxColors.emerald,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Wrap(
                              children: _statusOptions.map((option) {
                                return Padding(
                                  padding: const EdgeInsets.only(right: 8, bottom: 8),
                                  child: FilterChip(
                                    label: Text(option.$2),
                                    selected: _statuses.contains(option.$1),
                                    onSelected: (checked) => setState(() {
                                      _statuses = checked
                                          ? <String>{..._statuses, option.$1}
                                          : _statuses.where((s) => s != option.$1).toSet();
                                    }),
                                  ),
                                );
                              }).toList(),
                            ),
                            const SizedBox(height: 10),
                            const Text(
                              'Transaction columns',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: ShonaxColors.emerald,
                              ),
                            ),
                            Wrap(
                              children: _columnOptions.map((option) {
                                return SizedBox(
                                  width: 190,
                                  child: CheckboxListTile(
                                    contentPadding: EdgeInsets.zero,
                                    dense: true,
                                    title: Text(option.$2, style: const TextStyle(fontSize: 12)),
                                    value: _columns.contains(option.$1),
                                    onChanged: (checked) => setState(() {
                                      _columns = checked == true
                                          ? <String>{..._columns, option.$1}
                                          : _columns.where((c) => c != option.$1).toSet();
                                    }),
                                  ),
                                );
                              }).toList(),
                            ),
                            const SizedBox(height: 10),
                            const Text(
                              'Customer fields',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: ShonaxColors.emerald,
                              ),
                            ),
                            if (_customerFields.isEmpty)
                              const Padding(
                                padding: EdgeInsets.symmetric(vertical: 8),
                                child: Text(
                                  'This link does not collect customer fields.',
                                  style: TextStyle(fontSize: 12, color: Color(0xFF67736C)),
                                ),
                              )
                            else
                              Wrap(
                                children: _customerFields.map((field) {
                                  return SizedBox(
                                    width: 190,
                                    child: CheckboxListTile(
                                      contentPadding: EdgeInsets.zero,
                                      dense: true,
                                      title: Text(
                                        _fieldLabel(field),
                                        style: const TextStyle(fontSize: 12),
                                      ),
                                      value: _customerFields.contains(field),
                                      onChanged: (checked) => setState(() {
                                        _customerFields = checked == true
                                            ? <String>{..._customerFields, field}
                                            : _customerFields
                                                .where((f) => f != field)
                                                .toSet();
                                      }),
                                    ),
                                  );
                                }).toList(),
                              ),
                            const SizedBox(height: 16),
                            SegmentedButton<String>(
                              segments: const [
                                ButtonSegment(value: 'pdf', label: Text('PDF')),
                                ButtonSegment(value: 'xlsx', label: Text('XLSX')),
                              ],
                              selected: <String>{_format},
                              showSelectedIcon: false,
                              onSelectionChanged: (values) =>
                                  setState(() => _format = values.first),
                            ),
                            const SizedBox(height: 14),
                            ElevatedButton.icon(
                              onPressed: _busy ? null : _downloadLinkReport,
                              icon: const Icon(Icons.file_download_outlined, size: 18),
                              label: Text(
                                _busy
                                    ? 'Preparing report…'
                                    : 'Download ${_format.toUpperCase()} Report',
                              ),
                            ),
                          ],
                        ],
                      );
                    },
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 16),
                    ErrorBanner(message: _error!),
                  ],
                  const SizedBox(height: 28),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AnalyticsMetric extends StatelessWidget {
  const _AnalyticsMetric({
    required this.icon,
    required this.tone,
    required this.value,
    required this.label,
  });

  final IconData icon;
  final Color tone;
  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Theme.of(context).cardTheme.color ?? Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: ShonaxColors.line),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(9),
            decoration: BoxDecoration(color: tone, shape: BoxShape.circle),
            child: Icon(icon, size: 19, color: Colors.white),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  value,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.3,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  label,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 11.5,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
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

class _RevenueTrendPainter extends CustomPainter {
  _RevenueTrendPainter({required this.amounts, required this.color});

  final List<int> amounts;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    if (amounts.isEmpty || size.width <= 16 || size.height <= 16) return;
    var maxAmount = 0;
    for (final amount in amounts) {
      if (amount > maxAmount) maxAmount = amount;
    }
    final maxY = (maxAmount <= 0 ? 1 : maxAmount).toDouble();
    const padLeft = 6.0;
    const padRight = 10.0;
    const padTop = 10.0;
    const padBottom = 10.0;
    final plotWidth = size.width - padLeft - padRight;
    final plotHeight = size.height - padTop - padBottom;

    final gridPaint = Paint()
      ..color = color.withValues(alpha: 0.12)
      ..strokeWidth = 1;
    for (var i = 0; i <= 3; i++) {
      final y = padTop + plotHeight * i / 3;
      canvas.drawLine(
        Offset(padLeft, y),
        Offset(padLeft + plotWidth, y),
        gridPaint,
      );
    }

    Offset pointAt(int index) {
      final x = amounts.length == 1
          ? padLeft + plotWidth / 2
          : padLeft + plotWidth * index / (amounts.length - 1);
      final ratio = amounts[index] / maxY;
      final y = padTop + plotHeight * (1 - ratio);
      return Offset(x, y);
    }

    final linePath = Path();
    for (var i = 0; i < amounts.length; i++) {
      final point = pointAt(i);
      if (i == 0) {
        linePath.moveTo(point.dx, point.dy);
      } else {
        linePath.lineTo(point.dx, point.dy);
      }
    }

    final fillPath = Path.from(linePath)
      ..lineTo(padLeft + plotWidth, padTop + plotHeight)
      ..lineTo(padLeft, padTop + plotHeight)
      ..close();
    canvas.drawPath(
      fillPath,
      Paint()..color = color.withValues(alpha: 0.14),
    );
    canvas.drawPath(
      linePath,
      Paint()
        ..color = color
        ..strokeWidth = 2.5
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
    final dotPaint = Paint()..color = color;
    final dotBorder = Paint()..color = Colors.white;
    for (var i = 0; i < amounts.length; i++) {
      final point = pointAt(i);
      canvas.drawCircle(point, 4.5, dotBorder);
      canvas.drawCircle(point, 3, dotPaint);
    }
  }

  @override
  bool shouldRepaint(_RevenueTrendPainter oldDelegate) =>
      oldDelegate.color != color || oldDelegate.amounts != amounts;
}
