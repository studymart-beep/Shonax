library shonax_app.screens;

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../core/api_client.dart';
import '../core/app_scope.dart';
import '../core/file_share.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import '../theme.dart';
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
      _summary = _loadSummary(force: true);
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
      appBar: AppBar(
        title: const Text('Reports'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => setState(() {
              _summary = _loadSummary(force: true);
              _links = _loadLinks(force: true);
            }),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          setState(() {
            _summary = _loadSummary(force: true);
            _links = _loadLinks(force: true);
          });
          await _summary;
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            ResponsiveContainer(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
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
                  FutureBuilder<ReportSummaryData>(
                    future: _summary,
                    builder: (context, snapshot) {
                      if (snapshot.connectionState == ConnectionState.waiting) {
                        return const LoadingView(message: 'Calculating report…');
                      }
                      if (snapshot.hasError || !snapshot.hasData) {
                        return ErrorView(
                          message: snapshot.error is ApiException
                              ? (snapshot.error! as ApiException).message
                              : 'Report summary is unavailable.',
                          onRetry: () =>
                              setState(() => _summary = _loadSummary(force: true)),
                        );
                      }
                      final summary = snapshot.data!;
                      return LayoutBuilder(
                        builder: (context, constraints) => GridView.count(
                          crossAxisCount: constraints.maxWidth >= 620 ? 3 : 2,
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          mainAxisSpacing: 10,
                          crossAxisSpacing: 10,
                          childAspectRatio: 1.45,
                          children: [
                            MetricCard(
                              label: 'Gross collected',
                              value: MoneyFormat.minor(
                                summary.grossMinor,
                                summary.currency,
                                compact: true,
                              ),
                              icon: Icons.payments_outlined,
                            ),
                            MetricCard(
                              label: 'Net after refunds',
                              value: MoneyFormat.minor(
                                summary.netMinor,
                                summary.currency,
                                compact: true,
                              ),
                              icon: Icons.account_balance_wallet_outlined,
                              tone: ShonaxColors.success,
                            ),
                            MetricCard(
                              label: 'Successful payments',
                              value: '${summary.successfulCount}',
                              icon: Icons.check_circle_outline,
                            ),
                            MetricCard(
                              label: 'Refunded',
                              value: MoneyFormat.minor(
                                summary.refundedMinor,
                                summary.currency,
                                compact: true,
                              ),
                              icon: Icons.undo_rounded,
                              tone: ShonaxColors.warning,
                            ),
                          ],
                        ),
                      );
                    },
                  ),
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
