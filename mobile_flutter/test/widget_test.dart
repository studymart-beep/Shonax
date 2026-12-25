library shonax_app.model_test;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:shonax_app/core/formatters.dart';
import 'package:shonax_app/models/models.dart';
import 'package:shonax_app/theme.dart';
import 'package:shonax_app/widgets/app_chrome.dart';
import 'package:shonax_app/widgets/common.dart';

void main() {
  test('money formatter renders backend minor units', () {
    expect(MoneyFormat.minor(150050, 'NGN'), contains('1,500.50'));
    expect(MoneyFormat.minor(150050, 'NGN'), startsWith('₦'));
    expect(MoneyFormat.minor(250000, 'NGN', compact: true), '₦2.5k');
  });

  test('report summary maps backend fields', () {
    final summary = ReportSummaryData.fromJson(<String, dynamic>{
      'currency': 'NGN',
      'from': '2026-01-01T00:00:00.000Z',
      'to': '2026-01-31T23:59:59.000Z',
      'grossMinor': 250000,
      'netMinor': 247500,
      'successfulCount': 5,
      'refundedMinor': 2500,
    });
    expect(summary.currency, 'NGN');
    expect(summary.grossMinor, 250000);
    expect(summary.netMinor, 247500);
    expect(summary.successfulCount, 5);
    expect(summary.refundedMinor, 2500);
  });

  test('payout account keeps backend outcome flags', () {
    final account = PayoutAccountData.fromJson(<String, dynamic>{
      'hasAccount': true,
      'unchanged': true,
      'payout': <String, dynamic>{
        'settlementReady': true,
        'bankName': 'GTBank',
        'accountNumber': '****6789',
        'verifiedAccountName': 'John Doe',
      },
    });
    expect(account.hasAccount, isTrue);
    expect(account.settlementReady, isTrue);
    expect(account.unchanged, isTrue);
    expect(account.updated, isFalse);
    expect(account.bankName, 'GTBank');
    expect(account.maskedAccountNumber, '****6789');
    expect(account.accountName, 'John Doe');
  });

  testWidgets('payout chrome fits a narrow phone without overflow',
      (tester) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: Scaffold(
          appBar: ShonaxPageHeader(),
          body: ListView(
            children: const [
              Padding(
                padding: EdgeInsets.all(20),
                child: FeatureBanner(
                  icon: Icons.history_rounded,
                  title: 'View Payout History',
                  subtitle: 'See your past payout transactions.',
                  decorated: true,
                ),
              ),
              Padding(
                padding: EdgeInsets.symmetric(horizontal: 20),
                child: InfoBanner(
                  message: 'Payouts are processed within 1–3 business days.',
                ),
              ),
            ],
          ),
        ),
      ),
    );

    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  test('payment status keeps authoritative charged amount', () {
    final status = PaymentStatusData.fromJson(<String, dynamic>{
      'reference': 'SHX-TEST',
      'status': 'successful',
      'amountMinor': 100000,
      'chargedAmountMinor': 101500,
      'currency': 'NGN',
    });
    expect(status.isSuccessful, isTrue);
    expect(status.chargedAmountMinor, 101500);
  });

  test('historical payout without a recorded destination is not faked', () {
    final legacy = PayoutItem.fromJson(<String, dynamic>{
      'id': 'payout-legacy',
      'status': 'paid',
      'amountMinor': 9900,
      'currency': 'NGN',
      'reference': 'po_PAY-LEGACY',
      'bankName': null,
      'bankAccountNumber': null,
      'accountName': null,
      'destinationRecorded': false,
    });
    expect(legacy.destinationRecorded, isFalse);
    expect(legacy.bankName, isNull);

    // Older backends omit the flag; keep showing what they returned.
    final existing = PayoutItem.fromJson(<String, dynamic>{
      'id': 'payout-1',
      'status': 'paid',
      'amountMinor': 9900,
      'currency': 'NGN',
      'reference': 'po_PAY-1',
      'bankName': 'GTBank',
      'bankAccountNumber': '****6789',
    });
    expect(existing.destinationRecorded, isTrue);
    expect(existing.bankName, 'GTBank');
  });
}
