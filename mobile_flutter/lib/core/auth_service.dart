library shonax_app.core;

import 'package:supabase_flutter/supabase_flutter.dart';

import '../app_config.dart';
import 'api_client.dart';
import 'repository.dart';

class AuthFailure implements Exception {
  const AuthFailure(this.message);

  final String message;

  @override
  String toString() => message;
}

class SignInOutcome {
  const SignInOutcome({this.needsMfa = false, this.needsVerification = false});

  final bool needsMfa;
  final bool needsVerification;
}

/// Wraps the existing Supabase Auth flow. No passwords or tokens are handled
/// by Express; the backend only validates the Bearer access token.
class AuthService {
  AuthService(this._client, this._repository);

  final SupabaseClient _client;
  final AppRepository _repository;

  Stream<AuthState> get authChanges => _client.auth.onAuthStateChange;

  Session? get session => _client.auth.currentSession;

  User? get user => _client.auth.currentUser;

  String? get email => user?.email;

  Future<bool> get needsMfa async {
    try {
      final level = _client.auth.mfa.getAuthenticatorAssuranceLevel();
      return level.currentLevel?.name == 'aal1' &&
          level.nextLevel?.name == 'aal2';
    } on Object {
      return false;
    }
  }

  Future<SignInOutcome> signIn({
    required String email,
    required String password,
  }) async {
    try {
      await _client.auth.signInWithPassword(email: email.trim(), password: password);
      final current = _client.auth.currentUser;
      if (current == null || current.emailConfirmedAt == null) {
        return const SignInOutcome(needsVerification: true);
      }
      return SignInOutcome(needsMfa: await needsMfa);
    } on AuthException catch (error) {
      throw AuthFailure(_friendlyAuthMessage(error.message));
    } catch (_) {
      throw const AuthFailure(
        'Could not sign in. Check your connection and try again.',
      );
    }
  }

  /// Starts TOTP enrollment and returns the unverified factor id plus the
  /// setup secret/URI to present to the signed-in user. The secret is only
  /// returned for this setup flow; it is never logged or persisted.
  Future<({String factorId, String secret, String uri})> enrollTotp() async {
    try {
      final response = await _client.auth.mfa.enroll(
        factorType: FactorType.totp,
        issuer: 'SHONAX',
        friendlyName: 'SHONAX mobile app',
      );
      final totp = response.totp;
      if (totp == null) {
        throw const AuthFailure('Two-step verification setup is unavailable.');
      }
      return (factorId: response.id, secret: totp.secret, uri: totp.uri);
    } on AuthException catch (error) {
      throw AuthFailure(_friendlyAuthMessage(error.message));
    } on AuthFailure {
      rethrow;
    } catch (_) {
      throw const AuthFailure(
        'Could not start two-step verification setup. Try again.',
      );
    }
  }

  /// Removes an unverified enrollment that the user cancelled.
  Future<void> cancelMfaEnrollment(String factorId) async {
    try {
      await _client.auth.mfa.unenroll(factorId);
    } on Object {
      // Best effort: an unverified factor cannot complete sign-in.
    }
  }

  /// Verifies a newly enrolled factor by id. Used by the setup flow so the
  /// code is checked against the factor that was just created.
  Future<void> verifyEnrollment(String factorId, String code) async {
    try {
      await _client.auth.mfa.challengeAndVerify(
        factorId: factorId,
        code: code.replaceAll(RegExp(r'[^0-9]'), '').trim(),
      );
    } on AuthException catch (error) {
      throw AuthFailure(_friendlyAuthMessage(error.message));
    } on AuthFailure {
      rethrow;
    } catch (_) {
      throw const AuthFailure('That verification code is incorrect or has expired.');
    }
  }

  Future<void> verifyMfa(String code) async {
    try {
      final factors = await _client.auth.mfa.listFactors();
      final factor = factors.totp.isNotEmpty
          ? factors.totp.first
          : (factors.all.isNotEmpty ? factors.all.first : null);
      if (factor == null) {
        throw const AuthFailure('No two-step verification method is connected.');
      }
      await _client.auth.mfa.challengeAndVerify(
        factorId: factor.id,
        code: code.replaceAll(RegExp(r'[^0-9]'), '').trim(),
      );
    } on AuthException catch (error) {
      throw AuthFailure(_friendlyAuthMessage(error.message));
    } on AuthFailure {
      rethrow;
    } catch (_) {
      throw const AuthFailure('The code could not be verified. Try again.');
    }
  }

  Future<void> recoverMfa(String recoveryCode) async {
    try {
      final recovered = await _repository.recoverMfa(recoveryCode.trim());
      if (!recovered) {
        throw const AuthFailure('That recovery code was not accepted.');
      }
      await signOut();
    } on ApiException catch (error) {
      throw AuthFailure(error.message);
    }
  }

  Future<void> signUp({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    required String businessName,
    required bool termsAccepted,
  }) async {
    await _repository.registrationAttempt(email.trim());
    try {
      final response = await _client.auth.signUp(
        email: email.trim(),
        password: password,
        emailRedirectTo: AppConfig.authCallback,
        data: <String, dynamic>{
          'full_name': fullName.trim(),
          'phone': phone.trim(),
          // Existing backend stores the business name on the profile but does
          // not change the account type. Keep 'individual' to avoid silently
          // altering account types; only the name is passed through.
          'account_type': 'individual',
          'business_name': businessName.trim().isEmpty ? null : businessName.trim(),
          'terms_accepted': termsAccepted ? 'true' : 'false',
          'terms_version': '1.0',
        },
      );
      if (response.session == null && response.user == null) {
        throw const AuthFailure('Registration could not be completed.');
      }
    } on AuthException catch (error) {
      throw AuthFailure(_friendlyAuthMessage(error.message));
    } catch (_) {
      throw const AuthFailure(
        'Could not create your account. Check your connection and try again.',
      );
    }
  }

  Future<void> sendPasswordReset(String email) async {
    try {
      await _client.auth.resetPasswordForEmail(
        email.trim(),
        redirectTo: AppConfig.authCallback,
      );
    } on AuthException catch (error) {
      throw AuthFailure(_friendlyAuthMessage(error.message));
    } catch (_) {
      throw const AuthFailure(
        'Could not send the reset link. Check your connection and try again.',
      );
    }
  }

  Future<void> updatePassword(String password) async {
    if (password.length < 8) {
      throw const AuthFailure('Use at least 8 characters for your new password.');
    }
    try {
      await _client.auth.updateUser(UserAttributes(password: password));
    } on AuthException catch (error) {
      throw AuthFailure(_friendlyAuthMessage(error.message));
    }
  }

  Future<void> resendVerification(String email) async {
    try {
      await _client.auth.resend(
        email: email.trim(),
        type: OtpType.signup,
        emailRedirectTo: AppConfig.authCallback,
      );
    } on AuthException catch (error) {
      throw AuthFailure(_friendlyAuthMessage(error.message));
    } catch (_) {
      throw const AuthFailure(
        'Could not resend the confirmation email. Please try again.',
      );
    }
  }

  Future<void> signOut() async {
    await _client.auth.signOut();
    _repository.invalidate();
  }

  String _friendlyAuthMessage(String message) {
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
    if (lower.contains('invalid totp') || lower.contains('invalid code')) {
      return 'That verification code is incorrect or has expired.';
    }
    return message;
  }
}
