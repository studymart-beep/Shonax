library shonax_app.screens;

import 'dart:async';

import 'package:flutter/material.dart';

import '../core/api_client.dart';
import '../core/app_scope.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/common.dart';

const _statusOptions = <String?>[
  null,
  'successful',
  'pending',
  'processing',
  'requires_action',
  'failed',
  'cancelled',
  'refunded',
  'partially_refunded',
  'disputed',
];

class PaymentsScreen extends StatefulWidget {
  const PaymentsScreen({super.key});

  @override
  State<PaymentsScreen> createState() => _PaymentsScreenState();
}

class _PaymentsScreenState extends State<PaymentsScreen> {
  final _search = TextEditingController();
  Timer? _debounce;
  String? _status;
  List<TransactionItem> _items = const [];
  PageInfo _page = const PageInfo();
  late Future<void> _initialLoad;
  String? _error;
  bool _loadingMore = false;

  bool _initialized = false;

  @override
  void initState() {
    super.initState();
    _search.addListener(() {
      _debounce?.cancel();
      _debounce = Timer(const Duration(milliseconds: 350), () {
        if (mounted) setState(() => _initialLoad = _load(reset: true));
      });
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initialized) {
      _initialLoad = _load(reset: true);
      _initialized = true;
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  Future<void> _load({bool reset = false, bool force = false}) async {
    setState(() {
      _error = null;
      if (reset) _items = const [];
    });
    try {
      final response = await AppScope.of(context).repository.transactions(
            status: _status,
            search: _search.text.trim().isEmpty ? null : _search.text.trim(),
            offset: reset ? 0 : _page.nextOffset,
            force: force,
          );
      if (!mounted) return;
      setState(() {
        _items = reset
            ? response.data
            : <TransactionItem>[..._items, ...response.data];
        _page = response.page ?? const PageInfo();
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (reset && mounted) setState(() {});
    }
  }

  Future<void> _loadMore() async {
    if (_loadingMore || !_page.hasMore) return;
    setState(() => _loadingMore = true);
    await _load();
    if (mounted) setState(() => _loadingMore = false);
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: () => _load(reset: true, force: true),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          ResponsiveContainer(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _search,
                  decoration: const InputDecoration(
                    hintText: 'Search by reference or customer',
                    prefixIcon: Icon(Icons.search_rounded, size: 20),
                  ),
                ),
                const SizedBox(height: 12),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: _statusOptions.map((status) {
                      return Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(
                            status == null ? 'All' : statusLabel(status),
                          ),
                          selected: _status == status,
                          onSelected: (_) {
                            if (_status == status) return;
                            setState(() {
                              _status = status;
                              _initialLoad = _load(reset: true);
                            });
                          },
                        ),
                      );
                    }).toList(),
                  ),
                ),
                const SizedBox(height: 18),
                FutureBuilder<void>(
                  future: _initialLoad,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState == ConnectionState.waiting &&
                        _items.isEmpty) {
                      return const LoadingView(message: 'Loading payments…');
                    }
                    if (_error != null) {
                      return ErrorView(
                        message: _error!,
                        onRetry: () => setState(
                          () => _initialLoad = _load(reset: true, force: true),
                        ),
                      );
                    }
                    if (_items.isEmpty) {
                      return const EmptyView(
                        title: 'No payments found',
                        message: 'Payments made through your links will appear here.',
                        icon: Icons.receipt_long_outlined,
                      );
                    }
                    return Column(
                      children: [
                        ..._items.map(
                          (item) => _PaymentTile(item: item),
                        ),
                        if (_page.hasMore)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 14),
                            child: OutlinedButton(
                              onPressed: _loadingMore ? null : _loadMore,
                              child: _loadingMore
                                  ? const SizedBox(
                                      height: 18,
                                      width: 18,
                                      child: CircularProgressIndicator(strokeWidth: 2),
                                    )
                                  : const Text('Load more'),
                            ),
                          ),
                      ],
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

class _PaymentTile extends StatelessWidget {
  const _PaymentTile({required this.item});

  final TransactionItem item;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 9),
      child: Card(
        child: InkWell(
          borderRadius: BorderRadius.circular(20),
          onTap: () => Navigator.of(context).pushNamed(
            '/transactions/${item.id}',
            arguments: item,
          ),
          child: Padding(
            padding: const EdgeInsets.all(15),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: paymentTone(item.status) == 'success'
                        ? ShonaxColors.emeraldSoft
                        : paymentTone(item.status) == 'danger'
                            ? const Color(0xFFFCE7E7)
                            : ShonaxColors.orangeSoft,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    paymentTone(item.status) == 'success'
                        ? Icons.check_circle_outline
                        : paymentTone(item.status) == 'danger'
                            ? Icons.error_outline
                            : Icons.schedule_outlined,
                    size: 18,
                    color: paymentTone(item.status) == 'success'
                        ? ShonaxColors.success
                        : paymentTone(item.status) == 'danger'
                            ? ShonaxColors.danger
                            : ShonaxColors.warning,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        item.customerName.isEmpty
                            ? 'Customer'
                            : item.customerName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          color: ShonaxColors.charcoal,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        shortReference(item.reference),
                        style: const TextStyle(fontSize: 11.5, color: Color(0xFF7A857E)),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        DateFormatX.medium(item.createdAt),
                        style: const TextStyle(fontSize: 11, color: Color(0xFF8A948E)),
                      ),
                    ],
                  ),
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      MoneyFormat.minor(
                        item.displayedMerchantMinor,
                        item.currency,
                      ),
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: ShonaxColors.emeraldStrong,
                      ),
                    ),
                    const SizedBox(height: 5),
                    StatusChip(status: item.status),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
