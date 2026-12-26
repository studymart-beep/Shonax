import 'package:flutter_test/flutter_test.dart';

import 'package:shonax_app/core/security.dart';

void main() {
  group('checkout URL security', () {
    test('accepts HTTPS checkout URLs only', () {
      expect(isAllowedCheckoutUrl('https://checkout.paystack.com/abc'), isTrue);
      expect(isAllowedCheckoutUrl('https://example.com/pay'), isTrue);
    });

    test('rejects insecure or malformed checkout URLs', () {
      expect(isAllowedCheckoutUrl('http://checkout.paystack.com/abc'), isFalse);
      expect(isAllowedCheckoutUrl('javascript:alert(1)'), isFalse);
      expect(isAllowedCheckoutUrl('file:///etc/passwd'), isFalse);
      expect(isAllowedCheckoutUrl(''), isFalse);
      expect(isAllowedCheckoutUrl(null), isFalse);
      expect(isAllowedCheckoutUrl('/relative/path'), isFalse);
    });
  });

  group('auth callback scoping', () {
    test('allows only the explicit auth callback deep link', () {
      expect(
        isAuthCallbackUri(Uri.parse('shonax://auth-callback')),
        isTrue,
      );
      expect(
        isAuthCallbackUri(Uri.parse('shonax://auth-callback?code=abc')),
        isTrue,
      );
    });

    test('rejects non-auth app deep links', () {
      expect(isAuthCallbackUri(Uri.parse('shonax://payment-result?ref=1')), isFalse);
      expect(isAuthCallbackUri(Uri.parse('shonax://checkout/abc')), isFalse);
      expect(isAuthCallbackUri(Uri.parse('https://shonax.vercel.app/p/abc')), isFalse);
    });
  });

  group('auth error mapping', () {
    test('maps known auth errors to safe messages', () {
      expect(
        friendlyAuthMessage('Invalid login credentials'),
        'The email or password is incorrect.',
      );
      expect(
        friendlyAuthMessage('Token has expired or is invalid'),
        'That verification code is incorrect or has expired.',
      );
    });

    test('does not expose unknown raw errors', () {
      const raw = 'PostgrestException: JWT secret leaked: abc123';
      final message = friendlyAuthMessage(raw);
      expect(message, 'Something went wrong. Please try again.');
      expect(message.contains('JWT'), isFalse);
      expect(message.contains('abc123'), isFalse);
    });
  });
}
