library shonax_app.screens;

import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

import '../app_config.dart';
import '../core/api_client.dart';
import '../core/app_scope.dart';
import '../core/auth_service.dart';
import '../theme.dart';
import '../widgets/app_chrome.dart';
import '../widgets/common.dart';

class AuthShell extends StatelessWidget {
  const AuthShell({
    super.key,
    required this.title,
    required this.subtitle,
    required this.child,
    this.footer,
  });

  final String title;
  final String subtitle;
  final Widget child;
  final Widget? footer;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ShonaxColors.ivory,
      body: SafeArea(
        child: SingleChildScrollView(
          child: ResponsiveContainer(
            maxWidth: 480,
            padding: const EdgeInsets.fromLTRB(22, 28, 22, 24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const BrandMark(height: 54),
                const SizedBox(height: 34),
                Text(
                  title,
                  style: const TextStyle(
                    fontSize: 26,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.8,
                    color: ShonaxColors.emerald,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  subtitle,
                  style: const TextStyle(
                    fontSize: 14,
                    height: 1.55,
                    color: Color(0xFF66726B),
                  ),
                ),
                const SizedBox(height: 26),
                child,
                if (footer != null) ...[const SizedBox(height: 22), footer!],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class ErrorBanner extends StatelessWidget {
  const ErrorBanner({super.key, required this.message});

  final String message;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 16),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: const Color(0xFFFCE7E7),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: const Color(0xFFF3C4C4)),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(Icons.error_outline, size: 18, color: ShonaxColors.danger),
            const SizedBox(width: 9),
            Expanded(
              child: Text(
                message,
                style: const TextStyle(fontSize: 13, color: ShonaxColors.danger),
              ),
            ),
          ],
        ),
      );
}

class SuccessBanner extends StatelessWidget {
  const SuccessBanner({super.key, required this.message});

  final String message;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 16),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: ShonaxColors.emeraldSoft,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(Icons.check_circle_outline, size: 18, color: ShonaxColors.success),
            const SizedBox(width: 9),
            Expanded(
              child: Text(
                message,
                style: const TextStyle(fontSize: 13, color: ShonaxColors.emeraldStrong),
              ),
            ),
          ],
        ),
      );
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _obscure = true;
  bool _remember = true;
  bool _busy = false;
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_submitting) return;
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _submitting = true;
      _busy = true;
      _error = null;
    });
    try {
      final outcome = await AppScope.of(context).auth.signIn(
            email: _email.text,
            password: _password.text,
          );
      if (!mounted) return;
      if (outcome.needsVerification) {
        await Navigator.of(context).pushNamed(
          '/verify',
          arguments: _email.text.trim(),
        );
      } else if (outcome.needsMfa) {
        await Navigator.of(context).pushReplacementNamed('/mfa');
      } else {
        // Fully authenticated. Replace the whole auth stack with the dashboard
        // so the Back button cannot return to the login form.
        Navigator.of(context).pushNamedAndRemoveUntil(
          '/dashboard',
          (_) => false,
        );
      }
    } on AuthFailure catch (error) {
      if (mounted) setState(() => _error = error.message);
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'Sign in could not be completed. Please try again.');
      }
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
          _submitting = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthDecor(
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Welcome Back',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 30,
                height: 1.15,
                fontWeight: FontWeight.w800,
                letterSpacing: -1,
                color: ShonaxColors.emerald,
              ),
            ),
            const SizedBox(height: 10),
            const Text(
              'Log in to your SHONAX account\nand manage your payments.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 14, height: 1.5, color: Color(0xFF5F6B64)),
            ),
            const SizedBox(height: 28),
            if (_error != null) ErrorBanner(message: _error!),
            AppTextField(
              controller: _email,
              label: 'Email Address',
              hint: 'Email Address',
              showLabel: false,
              prefixIcon: Icons.mail_outline_rounded,
              keyboardType: TextInputType.emailAddress,
              validator: (value) => value == null || !value.contains('@')
                  ? 'Enter a valid email address.'
                  : null,
            ),
            const SizedBox(height: 16),
            AppTextField(
              controller: _password,
              label: 'Password',
              hint: 'Password',
              showLabel: false,
              prefixIcon: Icons.lock_outline_rounded,
              obscureText: _obscure,
              validator: (value) => value == null || value.isEmpty
                  ? 'Enter your password.'
                  : null,
              suffix: IconButton(
                onPressed: () => setState(() => _obscure = !_obscure),
                icon: Icon(
                  _obscure ? Icons.visibility_off_outlined : Icons.visibility_outlined,
                  size: 20,
                ),
              ),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                SizedBox(
                  width: 24,
                  height: 24,
                  child: Checkbox(
                    value: _remember,
                    onChanged: (value) => setState(() => _remember = value ?? false),
                    side: const BorderSide(color: ShonaxColors.emerald, width: 1.6),
                  ),
                ),
                const SizedBox(width: 8),
                const Text('Remember Me', style: TextStyle(fontSize: 13.5)),
                const Spacer(),
                TextButton(
                  onPressed: () => Navigator.of(context).pushNamed('/forgot'),
                  child: const Text(
                    'Forgot Password?',
                    style: TextStyle(color: ShonaxColors.orange),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),
            ElevatedButton(
              onPressed: _busy || _submitting ? null : _submit,
              style: ElevatedButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 20),
              ),
              child: _busy
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : Row(
                      children: const [
                        Icon(Icons.login_rounded, size: 21),
                        SizedBox(width: 14),
                        Expanded(
                          child: Text(
                            'Log In',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                          ),
                        ),
                        Icon(Icons.chevron_right_rounded, size: 20),
                      ],
                    ),
            ),
            const SizedBox(height: 24),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Text("Don't have an account? ", style: TextStyle(fontSize: 13.5)),
                TextButton(
                  onPressed: () => Navigator.of(context).pushNamed('/signup'),
                  child: const Text(
                    'Create Account',
                    style: TextStyle(
                      color: ShonaxColors.orange,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),
          ],
        ),
      ),
    );
  }
}

class SignupScreen extends StatefulWidget {
  const SignupScreen({super.key});

  @override
  State<SignupScreen> createState() => _SignupScreenState();
}

class _SignupScreenState extends State<SignupScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _businessName = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _obscurePassword = true;
  bool _obscureConfirm = true;
  bool _accepted = false;
  bool _busy = false;
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _businessName.dispose();
    _email.dispose();
    _phone.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _openLegal(String path) async {
    final uri = Uri.parse('${AppConfig.siteUrl}$path');
    if (!await launchUrl(uri, mode: LaunchMode.externalApplication) && mounted) {
      setState(() => _error = 'Could not open $path.');
    }
  }

  Future<void> _submit() async {
    if (_submitting) return;
    if (!_formKey.currentState!.validate()) return;
    if (!_accepted) {
      setState(() => _error = 'Accept the Terms of Service and Privacy Policy to continue.');
      return;
    }
    setState(() {
      _submitting = true;
      _busy = true;
      _error = null;
    });
    try {
      await AppScope.of(context).auth.signUp(
            fullName: _name.text,
            email: _email.text,
            phone: _phone.text,
            password: _password.text,
            businessName: _businessName.text,
            termsAccepted: _accepted,
          );
      if (!mounted) return;
      await Navigator.of(context).pushReplacementNamed(
        '/verify',
        arguments: _email.text.trim(),
      );
    } on AuthFailure catch (error) {
      if (mounted) setState(() => _error = error.message);
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } catch (_) {
      if (mounted) setState(() => _error = 'Registration could not be completed. Please try again.');
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
          _submitting = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthDecor(
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Create Account',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 30,
                height: 1.15,
                fontWeight: FontWeight.w800,
                letterSpacing: -1,
                color: ShonaxColors.emerald,
              ),
            ),
            const SizedBox(height: 8),
            const Text(
              'Join SHONAX and start collecting\npayments the easy way.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 14, height: 1.5, color: Color(0xFF5F6B64)),
            ),
            const SizedBox(height: 24),
            if (_error != null) ErrorBanner(message: _error!),
            AppTextField(
              controller: _name,
              label: 'Full Name',
              hint: 'Full Name',
              showLabel: false,
              prefixIcon: Icons.person_outline,
              validator: (value) => value == null || value.trim().length < 2
                  ? 'Enter your full name.'
                  : null,
            ),
            const SizedBox(height: 12),
            AppTextField(
              controller: _businessName,
              label: 'Business Name',
              hint: 'Business Name',
              showLabel: false,
              prefixIcon: Icons.business_outlined,
            ),
            const SizedBox(height: 12),
            AppTextField(
              controller: _email,
              label: 'Email Address',
              hint: 'Email Address',
              showLabel: false,
              prefixIcon: Icons.mail_outline_rounded,
              keyboardType: TextInputType.emailAddress,
              validator: (value) => value == null || !value.contains('@')
                  ? 'Enter a valid email address.'
                  : null,
            ),
            const SizedBox(height: 12),
            AppTextField(
              controller: _phone,
              label: 'Phone Number',
              hint: 'Phone Number',
              showLabel: false,
              prefixIcon: Icons.phone_outlined,
              keyboardType: TextInputType.phone,
              validator: (value) => value == null || value.trim().length < 7
                  ? 'Enter a valid phone number.'
                  : null,
            ),
            const SizedBox(height: 12),
            AppTextField(
              controller: _password,
              label: 'Password',
              hint: 'Password',
              showLabel: false,
              prefixIcon: Icons.lock_outline_rounded,
              obscureText: _obscurePassword,
              validator: (value) => value == null || value.length < 8
                  ? 'Use at least 8 characters.'
                  : null,
              suffix: IconButton(
                onPressed: () =>
                    setState(() => _obscurePassword = !_obscurePassword),
                icon: Icon(
                  _obscurePassword
                      ? Icons.visibility_off_outlined
                      : Icons.visibility_outlined,
                  size: 20,
                ),
              ),
            ),
            const SizedBox(height: 12),
            AppTextField(
              controller: _confirm,
              label: 'Confirm Password',
              hint: 'Confirm Password',
              showLabel: false,
              prefixIcon: Icons.lock_outline_rounded,
              obscureText: _obscureConfirm,
              validator: (value) => value != _password.text
                  ? 'Passwords do not match.'
                  : null,
              suffix: IconButton(
                onPressed: () =>
                    setState(() => _obscureConfirm = !_obscureConfirm),
                icon: Icon(
                  _obscureConfirm
                      ? Icons.visibility_off_outlined
                      : Icons.visibility_outlined,
                  size: 20,
                ),
              ),
            ),
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: _busy || _submitting ? null : _submit,
              style: ElevatedButton.styleFrom(
                minimumSize: const Size.fromHeight(52),
                padding: const EdgeInsets.symmetric(horizontal: 20),
              ),
              child: _busy
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : Row(
                      children: const [
                        Icon(Icons.person_add_alt_1_rounded, size: 21),
                        SizedBox(width: 14),
                        Expanded(
                          child: Text(
                            'Create Account',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                          ),
                        ),
                      ],
                    ),
            ),
            const SizedBox(height: 16),
            Row(
              children: const [
                Expanded(child: Divider(color: ShonaxColors.line)),
                Padding(
                  padding: EdgeInsets.symmetric(horizontal: 12),
                  child: Text('or', style: TextStyle(color: Color(0xFF67736C))),
                ),
                Expanded(child: Divider(color: ShonaxColors.line)),
              ],
            ),
            const SizedBox(height: 10),
            const GoogleSignInPlaceholder(),
            const SizedBox(height: 16),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(
                  width: 24,
                  height: 24,
                  child: Checkbox(
                    value: _accepted,
                    onChanged: (value) => setState(() => _accepted = value ?? false),
                    side: const BorderSide(color: ShonaxColors.emerald, width: 1.6),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(top: 3),
                    child: Text.rich(
                      TextSpan(
                        text: 'I agree to the ',
                        style: const TextStyle(fontSize: 12.5),
                        children: [
                          WidgetSpan(
                            child: InkWell(
                              onTap: () => _openLegal('/terms'),
                              child: const Text(
                                'Terms of Service',
                                style: TextStyle(
                                  fontSize: 12.5,
                                  color: ShonaxColors.orange,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ),
                          const TextSpan(text: ' and '),
                          WidgetSpan(
                            child: InkWell(
                              onTap: () => _openLegal('/privacy'),
                              child: const Text(
                                'Privacy Policy',
                                style: TextStyle(
                                  fontSize: 12.5,
                                  color: ShonaxColors.orange,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Text('Already registered? ', style: TextStyle(fontSize: 13.5)),
                TextButton(
                  onPressed: () => Navigator.of(context).pushReplacementNamed('/login'),
                  child: const Text(
                    'Log In',
                    style: TextStyle(
                      color: ShonaxColors.orange,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  bool _busy = false;
  String? _error;
  String? _message;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
      _message = null;
    });
    try {
      await AppScope.of(context).auth.sendPasswordReset(_email.text);
      if (mounted) {
        setState(() => _message = 'A secure reset link has been sent to your email.');
      }
    } on AuthFailure catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: SubPageHeader(),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(22, 16, 22, 28),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const FeatureBanner(
                    icon: Icons.lock_rounded,
                    title: 'Forgot Password',
                    subtitle:
                        'Reset your password and regain access to your account.',
                    decorated: true,
                  ),
                  const SizedBox(height: 28),
                  Center(
                    child: Container(
                      width: 116,
                      height: 116,
                      decoration: const BoxDecoration(
                        color: ShonaxColors.emeraldSoft,
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.lock_rounded,
                        size: 56,
                        color: ShonaxColors.emerald,
                      ),
                    ),
                  ),
                  const SizedBox(height: 18),
                  const Text(
                    'Reset Your Password',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                      color: ShonaxColors.emerald,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    "Enter your email address and we'll send you a secure link to reset your password.",
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 13.5,
                      height: 1.5,
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: 22),
                  Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_error != null) ErrorBanner(message: _error!),
                        if (_message != null)
                          SuccessBanner(message: _message!),
                        AppTextField(
                          controller: _email,
                          label: 'Email Address',
                          prefixIcon: Icons.mail_outline_rounded,
                          keyboardType: TextInputType.emailAddress,
                          validator: (value) {
                            final email = value?.trim() ?? '';
                            if (email.isEmpty) {
                              return 'Enter your email address.';
                            }
                            if (!RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')
                                .hasMatch(email)) {
                              return 'Enter a valid email address.';
                            }
                            return null;
                          },
                        ),
                        const SizedBox(height: 18),
                        ElevatedButton.icon(
                          onPressed: _busy ? null : _submit,
                          icon: _busy
                              ? const SizedBox(
                                  height: 18,
                                  width: 18,
                                  child:
                                      CircularProgressIndicator(strokeWidth: 2),
                                )
                              : const Icon(Icons.send_rounded, size: 18),
                          label: const Text('Send Reset Link'),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  const Row(
                    children: [
                      Expanded(child: Divider()),
                      Padding(
                        padding: EdgeInsets.symmetric(horizontal: 12),
                        child: Text('OR'),
                      ),
                      Expanded(child: Divider()),
                    ],
                  ),
                  const SizedBox(height: 18),
                  OutlinedButton.icon(
                    onPressed: () => Navigator.of(context)
                        .pushReplacementNamed('/login'),
                    icon: const Icon(Icons.arrow_back_rounded, size: 18),
                    label: const Text('Back to Login'),
                  ),
                  const SizedBox(height: 18),
                  const InfoBanner(
                    message:
                        'Check your email for the reset link. It may take a few minutes to arrive.',
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class ResetPasswordScreen extends StatefulWidget {
  const ResetPasswordScreen({super.key, required this.onDone});

  final VoidCallback onDone;

  @override
  State<ResetPasswordScreen> createState() => _ResetPasswordScreenState();
}

class _ResetPasswordScreenState extends State<ResetPasswordScreen> {
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_password.text != _confirm.text) {
      setState(() => _error = 'Passwords do not match.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final auth = AppScope.of(context).auth;
      if (auth.session == null) {
        throw const AuthFailure(
          'This reset link is no longer active. Request a new one and open it on this device.',
        );
      }
      await auth.updatePassword(_password.text);
      if (!mounted) return;
      widget.onDone();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Password updated. You are signed in.')),
      );
      Navigator.of(context).pushReplacementNamed('/dashboard');
    } on AuthFailure catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AuthShell(
        title: 'Choose a new password',
        subtitle: 'Use at least 8 characters. Your SHONAX account stays protected.',
        child: Form(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_error != null) ErrorBanner(message: _error!),
              AppTextField(
                controller: _password,
                label: 'New password',
                prefixIcon: Icons.lock_outline_rounded,
                obscureText: true,
              ),
              const SizedBox(height: 12),
              AppTextField(
                controller: _confirm,
                label: 'Confirm new password',
                prefixIcon: Icons.lock_outline_rounded,
                obscureText: true,
              ),
              const SizedBox(height: 18),
              ElevatedButton(
                onPressed: _busy ? null : _submit,
                child: _busy
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text('Update Password'),
              ),
            ],
          ),
        ),
      );
}

class VerifyEmailScreen extends StatefulWidget {
  const VerifyEmailScreen({super.key, this.email, this.info});

  final String? email;
  final String? info;

  @override
  State<VerifyEmailScreen> createState() => _VerifyEmailScreenState();
}

class _VerifyEmailScreenState extends State<VerifyEmailScreen> {
  bool _busy = false;
  String? _message;
  String? _error;

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context).auth;
    final email = widget.email ?? auth.email ?? 'your email address';
    return AuthShell(
      title: 'Verify your email',
      subtitle: 'Open the confirmation link we sent to $email, then return to SHONAX.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (widget.info != null) SuccessBanner(message: widget.info!),
          if (_error != null) ErrorBanner(message: _error!),
          if (_message != null) SuccessBanner(message: _message!),
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: ShonaxColors.emeraldSoft,
              borderRadius: BorderRadius.circular(16),
            ),
            child: const Icon(Icons.mark_email_read_outlined,
                size: 40, color: ShonaxColors.emerald),
          ),
          const SizedBox(height: 22),
          ElevatedButton(
            onPressed: _busy
                ? null
                : () async {
                    setState(() => _busy = true);
                    try {
                      await auth.resendVerification(email);
                      if (mounted) setState(() => _message = 'Confirmation email sent again.');
                    } on AuthFailure catch (error) {
                      if (mounted) setState(() => _error = error.message);
                    } finally {
                      if (mounted) setState(() => _busy = false);
                    }
                  },
            child: const Text('Resend Confirmation Email'),
          ),
          TextButton(
            onPressed: () async {
              await auth.signOut();
              if (context.mounted) Navigator.of(context).pushReplacementNamed('/login');
            },
            child: const Text('Use a different account'),
          ),
        ],
      ),
    );
  }
}

class MfaScreen extends StatefulWidget {
  const MfaScreen({super.key});

  @override
  State<MfaScreen> createState() => _MfaScreenState();
}

class _MfaScreenState extends State<MfaScreen> {
  final _code = TextEditingController();
  final _recovery = TextEditingController();
  bool _busy = false;
  bool _showRecovery = false;
  String? _error;
  String? _factorName;

  bool _initialized = false;

  @override
  void initState() {
    super.initState();
  }

  @override
  void dispose() {
    _code.dispose();
    _recovery.dispose();
    super.dispose();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initialized) {
      _loadFactor();
      _initialized = true;
    }
  }

  Future<void> _loadFactor() async {
    try {
      final factors = await AppScope.of(context).auth._mfaFactorsForDisplay();
      if (!mounted) return;
      setState(() => _factorName = factors);
    } catch (_) {
      // Verification still works without a friendly name.
    }
  }

  Future<void> _verify() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AppScope.of(context).auth.verifyMfa(_code.text);
      if (!mounted) return;
      Navigator.of(context).pushNamedAndRemoveUntil('/dashboard', (_) => false);
    } on AuthFailure catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _recover() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AppScope.of(context).auth.recoverMfa(_recovery.text);
    } on AuthFailure catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AuthShell(
        title: 'Two-step verification',
        subtitle: 'Enter the 6-digit code from your authenticator app to continue.',
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_error != null) ErrorBanner(message: _error!),
            if (_factorName != null)
              Container(
                padding: const EdgeInsets.all(12),
                margin: const EdgeInsets.only(bottom: 16),
                decoration: BoxDecoration(
                  color: ShonaxColors.emeraldSoft,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  'Connected method: $_factorName',
                  style: const TextStyle(fontSize: 13, color: ShonaxColors.emeraldStrong),
                ),
              ),
            AppTextField(
              controller: _code,
              label: 'Verification code',
              hint: '000000',
              prefixIcon: Icons.verified_user_outlined,
              keyboardType: TextInputType.number,
              maxLength: 6,
            ),
            const SizedBox(height: 18),
            ElevatedButton(
              onPressed: _busy ? null : _verify,
              child: _busy
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Verify and Continue'),
            ),
            const SizedBox(height: 8),
            TextButton(
              onPressed: () => setState(() => _showRecovery = !_showRecovery),
              child: Text(_showRecovery ? 'Use authenticator code' : 'Lost your device?'),
            ),
            if (_showRecovery) ...[
              const SizedBox(height: 8),
              AppTextField(
                controller: _recovery,
                label: 'Recovery code',
                prefixIcon: Icons.key_outlined,
                obscureText: true,
              ),
              const SizedBox(height: 10),
              OutlinedButton(
                onPressed: _busy ? null : _recover,
                child: const Text('Use Recovery Code'),
              ),
              const SizedBox(height: 8),
              const Text(
                'Using a recovery code removes the existing verification method. You will be asked to sign in again.',
                style: TextStyle(fontSize: 12, color: Color(0xFF67736C)),
              ),
            ],
            TextButton(
              onPressed: () async {
                await AppScope.of(context).auth.signOut();
                if (context.mounted) Navigator.of(context).pushReplacementNamed('/login');
              },
              child: const Text('Log out'),
            ),
          ],
        ),
      );
}

extension _MfaDisplay on AuthService {
  Future<String> _mfaFactorsForDisplay() async {
    // Exposed through the public Supabase client so the UI never handles
    // factor IDs or secrets; only a friendly label is displayed.
    final client = Supabase.instance.client.auth;
    final factors = await client.mfa.listFactors();
    if (factors.totp.isNotEmpty) {
      return factors.totp.first.friendlyName ?? 'Authenticator app';
    }
    if (factors.all.isNotEmpty) {
      return factors.all.first.friendlyName ?? 'Two-step verification';
    }
    return 'Two-step verification';
  }
}
