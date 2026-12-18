import 'package:intl/intl.dart';

/// All money values arrive from the backend as integer minor units. The app
/// never recalculates commission, fees or settlement amounts.
class MoneyFormat {
  const MoneyFormat._();

  static String minor(int amount, String currency, {bool compact = false}) {
    final value = amount / 100;
    if (compact && value.abs() >= 1000000) {
      return '${currencySymbol(currency)}${(value / 1000000).toStringAsFixed(1)}m';
    }
    if (compact && value.abs() >= 1000) {
      return '${currencySymbol(currency)}${(value / 1000).toStringAsFixed(1)}k';
    }
    final formatter = NumberFormat.currency(
      locale: 'en_NG',
      symbol: currencySymbol(currency),
      decimalDigits: 2,
    );
    return formatter.format(value);
  }

  static String currencySymbol(String currency) => switch (currency) {
        'NGN' => '₦',
        'USD' => r'$',
        'GBP' => '£',
        'EUR' => '€',
        _ => '$currency ',
      };

  static int nairaToMinor(String input) {
    final cleaned = input.replaceAll(RegExp(r'[^0-9.]'), '');
    if (cleaned.isEmpty) return 0;
    final amount = double.tryParse(cleaned) ?? 0;
    return (amount * 100).round();
  }
}

class DateFormatX {
  const DateFormatX._();

  static String short(Object? value) {
    final date = _parse(value);
    if (date == null) return '—';
    return DateFormat.yMMMd().format(date.toLocal());
  }

  static String medium(Object? value) {
    final date = _parse(value);
    if (date == null) return '—';
    return DateFormat('d MMM y, h:mm a').format(date.toLocal());
  }

  static DateTime? _parse(Object? value) {
    if (value == null) return null;
    if (value is DateTime) return value;
    if (value is String) return DateTime.tryParse(value);
    return null;
  }
}

String statusLabel(String? status) {
  if (status == null || status.isEmpty) return 'Unknown';
  return status
      .split('_')
      .map((part) => part.isEmpty ? part : part[0].toUpperCase() + part.substring(1))
      .join(' ');
}
