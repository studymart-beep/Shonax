library shonax_app.screens;

import 'package:flutter/material.dart';

import '../core/api_client.dart';
import '../core/app_scope.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// Read-only settlement view. Initiating, reversing or editing payouts is a
/// backend concern; the app never moves money.
class PayoutsScreen extends StatefulWidget {
  const PayoutsScreen({super.key});

  @override
  State<PayoutsScreen> createState() => _PayoutsScreenState();
}

class _PayoutsScreenState extends State<PayoutsScreen> {
  late Future<_PayoutSnapshot> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<_PayoutSnapshot> _load({bool force = false}) async {
    final repository = AppScope.of(context).repository;
    final results = await Future.wait([
      repository.payoutSummary(force: force),
      repository.payouts(force: force),
      repository.payoutAccount(force: force),
    ]);
    return _PayoutSnapshot(
      summary: results[0] as PayoutTotalData?,
      payouts: (results[1] as ApiResponse<List<PayoutItem>>).data,
      account: results[2] as PayoutAccountData,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Payouts'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () =>
                setState(() => _future = _load(force: true)),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async => setState(() => _future = _load(force: true)),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            FutureBuilder<_PayoutSnapshot>(
              future: _future,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting &&
                    !snapshot.hasData) {
                  return const LoadingView(message: 'Loading settlement records…');
                }
                if (snapshot.hasError || !snapshot.hasData) {
                  return ErrorView(
                    message: snapshot.error is ApiException
                        ? (snapshot.error! as ApiException).message
                        : 'Payout records could not be loaded.',
                    onRetry: () => setState(() => _future = _load(force: true)),
                  );
                }
                final data = snapshot.data!;
                return ResponsiveContainer(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Container(
                        padding: const EdgeInsets.all(18),
                        decoration: BoxDecoration(
                          color: ShonaxColors.emerald,
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Settlement summary',
                              style: TextStyle(fontSize: 13, color: Color(0xCCFFFFFF)),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              data.summary == null
                                  ? 'No settlement records yet'
                                  : MoneyFormat.minor(
                                      data.summary!.amountMinor,
                                      data.summary!.currency,
                                    ),
                              style: const TextStyle(
                                fontSize: 28,
                                fontWeight: FontWeight.w800,
                                color: Colors.white,
                              ),
                            ),
                            if (data.summary != null) ...[
                              const SizedBox(height: 5),
                              Text(
                                '${statusLabel(data.summary!.status)} · ${data.summary!.count} ${data.summary!.count == 1 ? 'payout' : 'payouts'}',
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: Color(0xCCFFFFFF),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const SectionTitle(title: 'Settlement account'),
                              const SizedBox(height: 8),
                              InfoRow(
                                label: 'Status',
                                value: data.account.settlementReady
                                    ? 'Ready to receive payouts'
                                    : 'Not connected',
                              ),
                              if (data.account.bankName != null)
                                InfoRow(
                                  label: 'Bank',
                                  value: data.account.bankName!,
                                ),
                              if (data.account.maskedAccountNumber != null)
                                InfoRow(
                                  label: 'Account',
                                  value: data.account.maskedAccountNumber!,
                                ),
                              if (data.account.accountName != null)
                                InfoRow(
                                  label: 'Account name',
                                  value: data.account.accountName!,
                                ),
                              const SizedBox(height: 8),
                              OutlinedButton(
                                onPressed: () => Navigator.of(context)
                                    .pushNamed('/settings/payment-account'),
                                child: const Text('Manage Payment Account'),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 24),
                      const SectionTitle(
                        title: 'Payout history',
                        subtitle: 'Read-only records from the settlement ledger',
                      ),
                      const SizedBox(height: 10),
                      if (data.payouts.isEmpty)
                        const EmptyView(
                          title: 'No payouts recorded',
                          message: 'Settlements created by SHONAX will appear here.',
                          icon: Icons.account_balance_outlined,
                        )
                      else
                        ...data.payouts.map(
                          (payout) => Card(
                            child: Padding(
                              padding: const EdgeInsets.all(15),
                              child: Row(
                                children: [
                                  Container(
                                    padding: const EdgeInsets.all(9),
                                    decoration: const BoxDecoration(
                                      color: ShonaxColors.mist,
                                      shape: BoxShape.circle,
                                    ),
                                    child: const Icon(
                                      Icons.account_balance_wallet_outlined,
                                      size: 18,
                                      color: ShonaxColors.emerald,
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          shortReference(payout.reference),
                                          style: const TextStyle(
                                            fontSize: 12.5,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          DateFormatX.medium(payout.createdAt),
                                          style: const TextStyle(
                                            fontSize: 11,
                                            color: Color(0xFF7A857E),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Column(
                                    crossAxisAlignment: CrossAxisAlignment.end,
                                    children: [
                                      Text(
                                        MoneyFormat.minor(
                                          payout.amountMinor,
                                          payout.currency,
                                        ),
                                        style: const TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w800,
                                          color: ShonaxColors.emeraldStrong,
                                        ),
                                      ),
                                      const SizedBox(height: 5),
                                      StatusChip(status: payout.status),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      const SizedBox(height: 20),
                      Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: ShonaxColors.mist,
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: const Text(
                          'Payout amounts and statuses come from the SHONAX settlement ledger. This screen never initiates, reverses or estimates a transfer.',
                          style: TextStyle(
                            fontSize: 12,
                            height: 1.5,
                            color: Color(0xFF67736C),
                          ),
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _PayoutSnapshot {
  const _PayoutSnapshot({
    required this.summary,
    required this.payouts,
    required this.account,
  });

  final PayoutTotalData? summary;
  final List<PayoutItem> payouts;
  final PayoutAccountData account;
}
