library shonax_app.model_test;

import 'package:flutter_test/flutter_test.dart';

import 'package:shonax_app/core/formatters.dart';
import 'package:shonax_app/models/models.dart';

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
}
