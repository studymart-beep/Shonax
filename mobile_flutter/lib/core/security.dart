library shonax_app.core;

import '../app_config.dart';

/// Returns true only for absolute HTTPS URLs.
bool isSecureHttpsUrl(String? value) {
  if (value == null) return false;
  final uri = Uri.tryParse(value.trim());
  if (uri == null) return false;
  return uri.isScheme('https') && uri.host.isNotEmpty;
}

/// Checkout URLs must be HTTPS and are only opened when they are absolute.
/// This prevents insecure or malformed provider URLs from being launched.
bool isAllowedCheckoutUrl(String? value) => isSecureHttpsUrl(value);

/// Returns true when a deep link URI is the app's Supabase auth callback.
/// Session detection must be limited to this callback to avoid treating other
/// app links as auth callbacks.
bool isAuthCallbackUri(Uri uri) {
  return uri.scheme == AppConfig.authScheme &&
      uri.host == AppConfig.authCallbackHost;
}

/// Maps authentication failures to generic, user-safe messages.
/// Raw provider/internal errors must not be surfaced to end users.
String friendlyAuthMessage(String message) {
  final lower = message.toLowerCase();
  if (lower.contains('invalid login credentials')) {
    return 'The email or password is incorrect.';
  }
  if (lower.contains('email not confirmed')) {
    return 'Confirm your email address before logging in.';
  }
  if (lower.contains('user already registered')) {
    return 'An account already exists for this email address.';
  }
  if (lower.contains('rate limit') || lower.contains('too many')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (lower.contains('weak password') || lower.contains('password should be')) {
    return 'Choose a stronger password with at least 8 characters.';
  }
  if (lower.contains('invalid totp') ||
      lower.contains('invalid code') ||
      lower.contains('token has expired')) {
    return 'That verification code is incorrect or has expired.';
  }
  if (lower.contains('network') ||
      lower.contains('socket') ||
      lower.contains('timeout') ||
      lower.contains('failed host lookup')) {
    return 'Could not connect. Check your connection and try again.';
  }
  return 'Something went wrong. Please try again.';
}
