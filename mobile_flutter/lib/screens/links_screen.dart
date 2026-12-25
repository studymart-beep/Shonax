library shonax_app.screens;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';

import '../core/api_client.dart';
import '../core/app_scope.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/app_chrome.dart';
import '../widgets/common.dart';

class LinksScreen extends StatefulWidget {
  const LinksScreen({super.key});

  @override
  State<LinksScreen> createState() => _LinksScreenState();
}

class _LinksScreenState extends State<LinksScreen> {
  final _search = TextEditingController();
  Timer? _debounce;
  String _status = '';
  List<PaymentLinkItem> _items = const [];
  PageInfo _page = const PageInfo();
  late Future<void> _initialLoad;
  late Future<PaymentLinkSummaryData> _summary;
  int _unread = 0;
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
      _summary = AppScope.of(context).repository.linkSummary();
      AppScope.of(context).repository.notifications().then((data) {
        if (mounted) setState(() => _unread = data.unreadCount);
      }).catchError((_) {});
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
      final response = await AppScope.of(context).repository.paymentLinks(
            status: _status.isEmpty ? null : _status,
            search: _search.text.trim().isEmpty ? null : _search.text.trim(),
            offset: reset ? 0 : _page.nextOffset,
            force: force,
          );
      if (!mounted) return;
      setState(() {
        _items = reset
            ? response.data
            : <PaymentLinkItem>[..._items, ...response.data];
        _page = response.page ?? const PageInfo();
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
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
      onRefresh: () {
        setState(() {
          _initialLoad = _load(reset: true, force: true);
          _summary = AppScope.of(context).repository.linkSummary(force: true);
        });
        return _initialLoad;
      },
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          AppHeader(
            displayName: AppScope.of(context).auth.email ?? 'SHONAX',
            unreadCount: _unread,
            onMenu: () => Navigator.of(context).pushNamed('/more'),
            onNotifications: () => Navigator.of(context).pushNamed('/settings/notifications'),
            onProfile: () => Navigator.of(context).pushNamed('/settings/profile'),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const FeatureBanner(
                  title: 'Payment Links',
                  subtitle: 'Create and manage your payment links',
                  icon: Icons.link_rounded,
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    onPressed: () => Navigator.of(context).pushNamed('/links/new'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: ShonaxColors.orange,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                    icon: const Icon(Icons.add_rounded, size: 20),
                    label: const Text(
                      'Create Payment Link',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                    ),
                  ),
                ),
                const SizedBox(height: 22),
                Row(
                  children: [
                    const Icon(Icons.list_alt_rounded,
                        color: ShonaxColors.emerald, size: 22),
                    const SizedBox(width: 8),
                    const Text(
                      'Your Payment Links',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                        color: ShonaxColors.emerald,
                      ),
                    ),
                    const Spacer(),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10),
                      decoration: BoxDecoration(
                        color: ShonaxColors.emeraldSoft,
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: DropdownButton<String>(
                        value: _status,
                        underline: const SizedBox.shrink(),
                        icon: const Icon(Icons.keyboard_arrow_down_rounded,
                            color: ShonaxColors.emerald),
                        items: const [
                          DropdownMenuItem(value: '', child: Text('All Links')),
                          DropdownMenuItem(value: 'active', child: Text('Active')),
                          DropdownMenuItem(value: 'disabled', child: Text('Disabled')),
                        ],
                        onChanged: (value) {
                          if (value == null || value == _status) return;
                          setState(() {
                            _status = value;
                            _initialLoad = _load(reset: true);
                          });
                        },
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                FutureBuilder<PaymentLinkSummaryData>(
                  future: _summary,
                  builder: (context, snapshot) {
                    if (!snapshot.hasData) {
                      return const SizedBox(height: 140);
                    }
                    final s = snapshot.data!;
                    return Column(
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: _SummaryCard(
                                icon: Icons.link_rounded,
                                value: '${s.totalLinks}',
                                label: 'Total Links',
                                color: ShonaxColors.emerald,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: _SummaryCard(
                                icon: Icons.check_circle_rounded,
                                value: '${s.successfulPayments}',
                                label: 'Successful',
                                color: ShonaxColors.success,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: _SummaryCard(
                                icon: Icons.schedule_rounded,
                                value: '${s.pendingPayments}',
                                label: 'Pending',
                                color: ShonaxColors.orange,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: _SummaryCard(
                                icon: Icons.cancel_rounded,
                                value: '${s.failedPayments}',
                                label: 'Failed',
                                color: ShonaxColors.danger,
                              ),
                            ),
                          ],
                        ),
                      ],
                    );
                  },
                ),
                const SizedBox(height: 18),
                TextField(
                  controller: _search,
                  decoration: const InputDecoration(
                    hintText: 'Search payment links',
                    prefixIcon: Icon(Icons.search_rounded, size: 20),
                  ),
                ),
                const SizedBox(height: 16),
                FutureBuilder<void>(
                  future: _initialLoad,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState == ConnectionState.waiting &&
                        _items.isEmpty) {
                      return const LoadingView(message: 'Loading payment links…');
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
                      return EmptyView(
                        title: 'No payment links found',
                        message: _search.text.isEmpty
                            ? 'Create your first link to start collecting payments.'
                            : 'Try a different search or filter.',
                        icon: Icons.link_off_rounded,
                        action: _search.text.isEmpty
                            ? ElevatedButton(
                                onPressed: () => Navigator.of(context)
                                    .pushNamed('/links/new'),
                                child: const Text('Create Payment Link'),
                              )
                            : null,
                      );
                    }
                    return Column(
                      children: [
                        ..._items.map(
                          (item) => _LinkTile(
                            link: item,
                            onTap: () => Navigator.of(context).pushNamed(
                              '/links/${item.id}',
                              arguments: item,
                            ),
                          ),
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

class _SummaryCard extends StatelessWidget {
  const _SummaryCard({
    required this.icon,
    required this.value,
    required this.label,
    required this.color,
  });

  final IconData icon;
  final String value;
  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: ShonaxColors.line),
      ),
      child: Row(
        children: [
          Icon(icon, color: color, size: 26),
          const SizedBox(width: 12),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                value,
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                  color: ShonaxColors.charcoal,
                ),
              ),
              Text(label, style: const TextStyle(fontSize: 12, color: Color(0xFF67736C))),
            ],
          ),
        ],
      ),
    );
  }
}

class _LinkTile extends StatelessWidget {
  const _LinkTile({required this.link, required this.onTap});

  final PaymentLinkItem link;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: ShonaxColors.line),
      ),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              CircleAvatar(
                backgroundColor: ShonaxColors.emeraldSoft,
                child: Icon(Icons.link_rounded, color: ShonaxColors.emerald, size: 20),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      link.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: ShonaxColors.charcoal,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      'Created: ${DateFormatX.medium(link.createdAt)}',
                      style: const TextStyle(fontSize: 11, color: Color(0xFF67736C)),
                    ),
                    const SizedBox(height: 5),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: ShonaxColors.emeraldSoft,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        link.shareUrl,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 10.5,
                          color: ShonaxColors.emerald,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              StatusChip(status: link.status),
              PopupMenuButton<String>(
                tooltip: 'Link actions',
                onSelected: (value) {
                  if (value == 'view') onTap();
                  if (value == 'edit') {
                    Navigator.of(context).pushNamed('/links/${link.id}/edit', arguments: link);
                  }
                },
                itemBuilder: (_) => const [
                  PopupMenuItem(value: 'view', child: Text('View details')),
                  PopupMenuItem(value: 'edit', child: Text('Edit link')),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class LinkDetailScreen extends StatefulWidget {
  const LinkDetailScreen({super.key, required this.linkId});

  final String linkId;

  @override
  State<LinkDetailScreen> createState() => _LinkDetailScreenState();
}

class _LinkDetailScreenState extends State<LinkDetailScreen> {
  late Future<PaymentLinkItem> _future;
  bool _busy = false;
  bool _initialized = false;

  @override
  void initState() {
    super.initState();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initialized) {
      final passed = _passedLink();
      _future = passed == null ? _load() : Future.value(passed);
      _initialized = true;
    }
  }

  PaymentLinkItem? _passedLink() {
    final args = ModalRoute.of(context)?.settings.arguments;
    return args is PaymentLinkItem && args.id == widget.linkId ? args : null;
  }

  Future<PaymentLinkItem> _load() =>
      AppScope.of(context).repository.paymentLink(widget.linkId);

  Future<void> _copy(String url) async {
    await Clipboard.setData(ClipboardData(text: url));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Payment link copied.')),
    );
  }

  Future<void> _share(String url, String title) async {
    await SharePlus.instance.share(
      ShareParams(text: 'Pay with SHONAX: $url', subject: title),
    );
  }

  Future<void> _deactivate(PaymentLinkItem link) async {
    final repository = AppScope.of(context).repository;
    final confirm = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Deactivate this link?'),
        content: const Text(
          'The link will stop accepting new payments. Existing payment records stay intact.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Deactivate'),
          ),
        ],
      ),
    );
    if (confirm != true) return;
    setState(() => _busy = true);
    try {
      await repository.deactivateLink(link.id);
      if (!mounted) return;
      setState(() => _future = _load());
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Payment link deactivated.')),
      );
    } on ApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.message)));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Payment link'),
        actions: [
          IconButton(
            tooltip: 'Edit link',
            icon: const Icon(Icons.edit_outlined),
            onPressed: () => Navigator.of(context)
                .pushNamed('/links/${widget.linkId}/edit'),
          ),
        ],
      ),
      body: FutureBuilder<PaymentLinkItem>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting &&
              !snapshot.hasData) {
            return const LoadingView(message: 'Loading link details…');
          }
          if (snapshot.hasError || !snapshot.hasData) {
            return ErrorView(
              message: snapshot.error is ApiException
                  ? (snapshot.error! as ApiException).message
                  : 'This link could not be loaded.',
              onRetry: () => setState(() => _future = _load()),
            );
          }
          final link = snapshot.data!;
          return RefreshIndicator(
            onRefresh: () async => setState(() => _future = _load()),
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              children: [
                ResponsiveContainer(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              link.title,
                              style: const TextStyle(
                                fontSize: 21,
                                fontWeight: FontWeight.w800,
                                color: ShonaxColors.emerald,
                              ),
                            ),
                          ),
                          StatusChip(status: link.status),
                        ],
                      ),
                      if (link.description != null) ...[
                        const SizedBox(height: 8),
                        Text(link.description!, style: const TextStyle(fontSize: 13.5)),
                      ],
                      const SizedBox(height: 20),
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(18),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(
                                MoneyFormat.minor(link.amountMinor, link.currency),
                                style: const TextStyle(
                                  fontSize: 28,
                                  fontWeight: FontWeight.w800,
                                  color: ShonaxColors.emeraldStrong,
                                ),
                              ),
                              const SizedBox(height: 14),
                              const Divider(),
                              InfoRow(label: 'Link code', value: link.code),
                              InfoRow(label: 'Status', value: statusLabel(link.status)),
                              InfoRow(
                                label: 'Created',
                                value: DateFormatX.medium(link.createdAt),
                              ),
                              InfoRow(
                                label: 'Expires',
                                value: link.expiresAt == null
                                    ? 'Never'
                                    : DateFormatX.medium(link.expiresAt),
                              ),
                              InfoRow(
                                label: 'Collected',
                                value: MoneyFormat.minor(
                                  link.stats.collectedMinor,
                                  link.currency,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 18),
                      Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: ShonaxColors.mist,
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Shareable payment URL',
                              style: TextStyle(fontSize: 12, color: Color(0xFF67736C)),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              link.shareUrl,
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w600,
                                color: ShonaxColors.emeraldStrong,
                              ),
                            ),
                            const SizedBox(height: 12),
                            Row(
                              children: [
                                Expanded(
                                  child: OutlinedButton.icon(
                                    onPressed: () => _copy(link.shareUrl),
                                    icon: const Icon(Icons.copy_all_outlined, size: 18),
                                    label: const Text('Copy'),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: ElevatedButton.icon(
                                    onPressed: () => _share(link.shareUrl, link.title),
                                    icon: const Icon(Icons.ios_share_rounded, size: 18),
                                    label: const Text('Share'),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 18),
                      if (link.customFields.isNotEmpty) ...[
                        const SectionTitle(title: 'Checkout fields'),
                        const SizedBox(height: 8),
                        Card(
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              children: [
                                for (final field in link.customFields)
                                  InfoRow(
                                    label: field.label,
                                    value:
                                        '${statusLabel(field.type)}${field.required ? " · required" : ""}',
                                  ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: 18),
                      ],
                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton.icon(
                              onPressed: () => Navigator.of(context).pushNamed(
                                '/checkout/${link.code}',
                                arguments: link,
                              ),
                              icon: const Icon(Icons.open_in_browser_rounded, size: 18),
                              label: const Text('Preview checkout'),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      if (link.status != 'disabled')
                        TextButton(
                          onPressed: _busy ? null : () => _deactivate(link),
                          style: TextButton.styleFrom(foregroundColor: ShonaxColors.danger),
                          child: const Text('Deactivate link'),
                        ),
                      const SizedBox(height: 24),
                    ],
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class TransactionDetailScreen extends StatelessWidget {
  const TransactionDetailScreen({super.key, required this.transactionId});

  final String transactionId;

  @override
  Widget build(BuildContext context) {
    final passed = ModalRoute.of(context)?.settings.arguments;
    final transaction = passed is TransactionItem ? passed : null;
    if (transaction == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Transaction')),
        body: FutureBuilder<TransactionItem>(
          future: AppScope.of(context).repository.transaction(transactionId),
          builder: (context, snapshot) {
            if (snapshot.connectionState == ConnectionState.waiting) {
              return const LoadingView();
            }
            if (snapshot.hasError || !snapshot.hasData) {
              return const ErrorView(message: 'Transaction could not be loaded.');
            }
            return _TransactionDetail(transaction: snapshot.data!);
          },
        ),
      );
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Transaction details')),
      body: _TransactionDetail(transaction: transaction),
    );
  }
}

class _TransactionDetail extends StatelessWidget {
  const _TransactionDetail({required this.transaction});

  final TransactionItem transaction;

  @override
  Widget build(BuildContext context) => ListView(
        children: [
          ResponsiveContainer(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      children: [
                        StatusChip(status: transaction.status),
                        const SizedBox(height: 12),
                        Text(
                          MoneyFormat.minor(
                            transaction.displayedMerchantMinor,
                            transaction.currency,
                          ),
                          style: const TextStyle(
                            fontSize: 30,
                            fontWeight: FontWeight.w800,
                            color: ShonaxColors.emerald,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'Merchant allocation · from backend record',
                          style: const TextStyle(fontSize: 12, color: Color(0xFF67736C)),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 18),
                const SectionTitle(title: 'Payment details'),
                const SizedBox(height: 8),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      children: [
                        InfoRow(label: 'Reference', value: transaction.reference),
                        InfoRow(label: 'Customer', value: transaction.customerName),
                        InfoRow(label: 'Email', value: transaction.customerEmail),
                        InfoRow(label: 'Description', value: transaction.description),
                        InfoRow(
                          label: 'Method',
                          value: transaction.paymentMethod.isEmpty
                              ? '—'
                              : statusLabel(transaction.paymentMethod),
                        ),
                        InfoRow(
                          label: 'Created',
                          value: DateFormatX.medium(transaction.createdAt),
                        ),
                        InfoRow(
                          label: 'Verified',
                          value: transaction.verifiedAt == null
                              ? 'Not yet verified'
                              : DateFormatX.medium(transaction.verifiedAt),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      );
}
