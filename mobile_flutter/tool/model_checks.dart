// Pure Dart verification of the native app's backend mapping helpers.
// Kept runnable without the Flutter test VM (which is unavailable on this
// Termux/Android build host).
import 'dart:io';

import 'package:shonax_app/core/formatters.dart';
import 'package:shonax_app/models/models.dart';

void check(bool condition, String message) {
  if (!condition) throw StateError(message);
}

void main() {
  check(
    MoneyFormat.minor(150050, 'NGN').contains('1,500.50'),
    'minor-unit formatting failed',
  );
  check(
    MoneyFormat.minor(250000, 'NGN', compact: true) == '₦2.5k',
    'compact formatting failed',
  );

  final summary = ReportSummaryData.fromJson(<String, dynamic>{
    'currency': 'NGN',
    'from': '2026-01-01T00:00:00.000Z',
    'to': '2026-01-31T23:59:59.000Z',
    'grossMinor': 250000,
    'netMinor': 247500,
    'successfulCount': 5,
    'refundedMinor': 2500,
  });
  check(summary.grossMinor == 250000, 'grossMinor mapping failed');
  check(summary.netMinor == 247500, 'netMinor mapping failed');
  check(summary.successfulCount == 5, 'successfulCount mapping failed');

  final status = PaymentStatusData.fromJson(<String, dynamic>{
    'reference': 'SHX-TEST',
    'status': 'successful',
    'amountMinor': 100000,
    'chargedAmountMinor': 101500,
    'currency': 'NGN',
  });
  check(status.isSuccessful, 'successful status parsing failed');
  check(status.chargedAmountMinor == 101500, 'charged amount parsing failed');

  stdout.writeln('SHONAX model checks passed.');
}
