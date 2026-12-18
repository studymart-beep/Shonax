library shonax_app.screens;

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../app_config.dart';
import '../core/api_client.dart';
import '../core/app_scope.dart';
import '../core/auth_service.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'auth_screens.dart';

class MoreScreen extends StatefulWidget {
  const MoreScreen({super.key});

  @override
  State<MoreScreen> createState() => _MoreScreenState();
}

class _MoreScreenState extends State<MoreScreen> {
  bool _signingOut = false;

  Future<void> _signOut() async {
    final auth = AppScope.of(context).auth;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Log out of SHONAX?'),
        content: const Text(
          'Your account stays secure. You will need your email and password to sign in again.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Log Out'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    setState(() => _signingOut = true);
    try {
      await auth.signOut();
      if (!mounted) return;
      Navigator.of(context).pushNamedAndRemoveUntil('/login', (_) => false);
    } on AuthFailure catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message)),
      );
      setState(() => _signingOut = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final email = AppScope.of(context).auth.email ?? 'Signed in';
    return RefreshIndicator(
      onRefresh: () async {
        AppScope.of(context).repository.invalidate();
        setState(() {});
      },
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          ResponsiveContainer(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(18),
                    child: Row(
                      children: [
                        Container(
                          width: 48,
                          height: 48,
                          decoration: const BoxDecoration(
                            color: ShonaxColors.emeraldSoft,
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(
                            Icons.person_outline_rounded,
                            color: ShonaxColors.emerald,
                          ),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'SHONAX account',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w800,
                                  color: ShonaxColors.emerald,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                email,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: Color(0xFF67736C),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                const SectionTitle(title: 'Workspace'),
                const SizedBox(height: 8),
                _MenuTile(
                  icon: Icons.bar_chart_rounded,
                  title: 'Reports',
                  subtitle: 'CSV, PDF and XLSX exports',
                  onTap: () => Navigator.of(context).pushNamed('/reports'),
                ),
                _MenuTile(
                  icon: Icons.account_balance_outlined,
                  title: 'Payouts',
                  subtitle: 'Read-only settlement records',
                  onTap: () => Navigator.of(context).pushNamed('/payouts'),
                ),
                const SizedBox(height: 20),
                const SectionTitle(title: 'Account settings'),
                const SizedBox(height: 8),
                _MenuTile(
                  icon: Icons.person_outline_rounded,
                  title: 'Profile',
                  subtitle: 'Name, email and phone number',
                  onTap: () => Navigator.of(context).pushNamed('/settings/profile'),
                ),
                _MenuTile(
                  icon: Icons.account_balance_wallet_outlined,
                  title: 'Payment Account',
                  subtitle: 'Settlement bank details',
                  onTap: () => Navigator.of(context)
                      .pushNamed('/settings/payment-account'),
                ),
                _MenuTile(
                  icon: Icons.shield_outlined,
                  title: 'Security',
                  subtitle: 'Two-step verification and recovery',
                  onTap: () => Navigator.of(context).pushNamed('/settings/security'),
                ),
                _MenuTile(
                  icon: Icons.notifications_none_rounded,
                  title: 'Notifications',
                  subtitle: 'In-app notification centre',
                  onTap: () =>
                      Navigator.of(context).pushNamed('/settings/notifications'),
                ),
                _MenuTile(
                  icon: Icons.tune_rounded,
                  title: 'Preferences',
                  subtitle: 'Currency, timezone and notification choices',
                  onTap: () =>
                      Navigator.of(context).pushNamed('/settings/preferences'),
                ),
                const SizedBox(height: 20),
                const SectionTitle(title: 'More'),
                const SizedBox(height: 8),
                _MenuTile(
                  icon: Icons.info_outline_rounded,
                  title: 'About SHONAX',
                  subtitle: 'Payments Made Simple.',
                  onTap: () => Navigator.of(context).pushNamed('/settings/about'),
                ),
                const SizedBox(height: 18),
                OutlinedButton.icon(
                  onPressed: _signingOut ? null : _signOut,
                  icon: _signingOut
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.logout_rounded, size: 18),
                  label: const Text('Log Out'),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: ShonaxColors.danger,
                    side: const BorderSide(color: ShonaxColors.danger),
                  ),
                ),
                const SizedBox(height: 28),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _MenuTile extends StatelessWidget {
  const _MenuTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Card(
        margin: const EdgeInsets.only(bottom: 9),
        child: ListTile(
          contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
          leading: Container(
            padding: const EdgeInsets.all(9),
            decoration: const BoxDecoration(
              color: ShonaxColors.emeraldSoft,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, size: 19, color: ShonaxColors.emerald),
          ),
          title: Text(
            title,
            style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700),
          ),
          subtitle: Text(subtitle, style: const TextStyle(fontSize: 11.5)),
          trailing: const Icon(Icons.chevron_right_rounded, size: 19),
          onTap: onTap,
        ),
      );
}

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key, required this.section});

  final String section;

  @override
  Widget build(BuildContext context) {
    return switch (section) {
      'profile' => const _SettingsPage(title: 'Profile', child: _ProfileSection()),
      'payment-account' => const _SettingsPage(
          title: 'Payment Account', child: _PaymentAccountSection()),
      'security' =>
        const _SettingsPage(title: 'Security', child: _SecuritySection()),
      'notifications' => const _SettingsPage(
          title: 'Notifications', child: _NotificationsSection()),
      'preferences' => const _SettingsPage(
          title: 'Preferences', child: _PreferencesSection()),
      'about' => const _SettingsPage(title: 'About', child: _AboutSection()),
      _ => const _SettingsPage(
          title: 'Settings', child: _SettingsIndex()),
    };
  }
}

class _SettingsPage extends StatelessWidget {
  const _SettingsPage({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(title)),
        body: RefreshIndicator(
          onRefresh: () async {
            AppScope.of(context).repository.invalidate();
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            children: [ResponsiveContainer(child: child)],
          ),
        ),
      );
}

class _SettingsIndex extends StatelessWidget {
  const _SettingsIndex();

  @override
  Widget build(BuildContext context) => const Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          EmptyView(
            title: 'Choose a settings section',
            message: 'Use More → Account settings to continue.',
            icon: Icons.settings_outlined,
          ),
        ],
      );
}

class _ProfileSection extends StatefulWidget {
  const _ProfileSection();

  @override
  State<_ProfileSection> createState() => _ProfileSectionState();
}

class _ProfileSectionState extends State<_ProfileSection> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _businessName = TextEditingController();
  late Future<ProfileData> _future;
  String? _loadedId;
  bool _busy = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    _businessName.dispose();
    super.dispose();
  }

  Future<ProfileData> _load({bool force = false}) =>
      AppScope.of(context).repository.profile(force: force);

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final updated = await AppScope.of(context).repository.saveProfile({
        'fullName': _name.text.trim(),
        'phone': _phone.text.trim(),
        'businessName': _businessName.text.trim().isEmpty
            ? null
            : _businessName.text.trim(),
      });
      if (!mounted) return;
      setState(() {
        _loadedId = updated.id;
        _future = Future.value(updated);
        _message = 'Profile updated.';
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _message = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<ProfileData>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const LoadingView(message: 'Loading profile…');
        }
        if (snapshot.hasError || !snapshot.hasData) {
          return ErrorView(
            message: snapshot.error is ApiException
                ? (snapshot.error! as ApiException).message
                : 'Profile could not be loaded.',
            onRetry: () => setState(() => _future = _load(force: true)),
          );
        }
        final profile = snapshot.data!;
        if (_loadedId != profile.id) {
          _loadedId = profile.id;
          _name.text = profile.fullName;
          _phone.text = profile.phone;
          _businessName.text = profile.businessName ?? '';
        }
        return Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_message != null) SuccessBanner(message: _message!),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    children: [
                      InfoRow(label: 'Email', value: profile.email),
                      InfoRow(
                        label: 'Account type',
                        value: statusLabel(profile.accountType),
                      ),
                      const Text(
                        'Your account type cannot be changed here. Add a business name if you trade under one.',
                        style: TextStyle(fontSize: 11.5, color: Color(0xFF67736C)),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
              AppTextField(
                controller: _name,
                label: 'Full name',
                prefixIcon: Icons.person_outline,
                validator: (value) => value == null || value.trim().isEmpty
                    ? 'Enter your full name.'
                    : null,
              ),
              const SizedBox(height: 12),
              AppTextField(
                controller: _phone,
                label: 'Phone number',
                prefixIcon: Icons.phone_outlined,
                keyboardType: TextInputType.phone,
                validator: (value) => value == null || value.trim().isEmpty
                    ? 'Enter your phone number.'
                    : null,
              ),
              const SizedBox(height: 12),
              AppTextField(
                controller: _businessName,
                label: 'Business name (optional)',
                prefixIcon: Icons.business_outlined,
              ),
              const SizedBox(height: 18),
              ElevatedButton(
                onPressed: _busy ? null : _save,
                child: _busy
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text('Save Profile'),
              ),
              const SizedBox(height: 24),
            ],
          ),
        );
      },
    );
  }
}

class _PayoutAccountView {
  const _PayoutAccountView({required this.account, required this.banks});

  final PayoutAccountData account;
  final List<(String, String)> banks;
}

class _PaymentAccountSection extends StatefulWidget {
  const _PaymentAccountSection();

  @override
  State<_PaymentAccountSection> createState() => _PaymentAccountSectionState();
}

class _PaymentAccountSectionState extends State<_PaymentAccountSection> {
  final _formKey = GlobalKey<FormState>();
  final _accountNumber = TextEditingController();
  late Future<_PayoutAccountView> _future;
  String? _bankName;
  bool _confirmChange = false;
  bool _busy = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  @override
  void dispose() {
    _accountNumber.dispose();
    super.dispose();
  }

  Future<_PayoutAccountView> _load({bool force = false}) async {
    final repository = AppScope.of(context).repository;
    final results =
        await Future.wait([repository.payoutAccount(force: force), repository.payoutBanks()]);
    return _PayoutAccountView(
      account: results[0] as PayoutAccountData,
      banks: results[1] as List<(String, String)>,
    );
  }

  Future<void> _save(PayoutAccountData account) async {
    if (!_formKey.currentState!.validate()) return;
    if (account.hasAccount && !_confirmChange) {
      setState(() => _message =
          'Confirm that you want to replace the connected settlement account.');
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final updated = await AppScope.of(context).repository.savePayoutAccount(
            bankName: _bankName ?? account.bankName ?? '',
            accountNumber: _accountNumber.text.trim(),
            confirmChange: account.hasAccount,
          );
      if (!mounted) return;
      _accountNumber.clear();
      setState(() {
        _confirmChange = false;
        _future = _load(force: true);
        _message = updated.hasAccount
            ? 'Settlement account saved and verified.'
            : 'Settlement account details were submitted.';
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _message = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_PayoutAccountView>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const LoadingView(message: 'Loading settlement account…');
        }
        if (snapshot.hasError || !snapshot.hasData) {
          return ErrorView(
            message: 'Settlement account details could not be loaded.',
            onRetry: () => setState(() => _future = _load(force: true)),
          );
        }
        final view = snapshot.data!;
        final account = view.account;
        _bankName ??= account.bankName;
        return Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_message != null) SuccessBanner(message: _message!),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      InfoRow(
                        label: 'Status',
                        value: account.settlementReady
                            ? 'Ready to receive payouts'
                            : 'Not ready',
                      ),
                      InfoRow(
                        label: 'Bank',
                        value: account.bankName ?? 'Not connected',
                      ),
                      InfoRow(
                        label: 'Account',
                        value: account.maskedAccountNumber ?? 'Not connected',
                      ),
                      InfoRow(
                        label: 'Verified name',
                        value: account.accountName ?? 'Pending',
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
              const SectionTitle(title: 'Connect or replace account'),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _bankName,
                decoration: const InputDecoration(
                  labelText: 'Bank',
                  prefixIcon: Icon(Icons.account_balance_outlined, size: 20),
                ),
                items: view.banks
                    .map(
                      (bank) => DropdownMenuItem<String>(
                        value: bank.$2,
                        child: Text(bank.$2),
                      ),
                    )
                    .toList(),
                onChanged: (value) => setState(() => _bankName = value),
                validator: (value) => value == null || value.isEmpty
                    ? 'Choose a bank.'
                    : null,
              ),
              const SizedBox(height: 12),
              AppTextField(
                controller: _accountNumber,
                label: 'Account number',
                hint: 'Digits only',
                prefixIcon: Icons.numbers_rounded,
                keyboardType: TextInputType.number,
                maxLength: 30,
                validator: (value) {
                  final digits = (value ?? '').replaceAll(RegExp(r'\s'), '');
                  if (!RegExp(r'^\d{6,30}$').hasMatch(digits)) {
                    return 'Enter a valid account number.';
                  }
                  return null;
                },
              ),
              if (account.hasAccount) ...[
                const SizedBox(height: 8),
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text(
                    'I confirm this replaces my current settlement account.',
                    style: TextStyle(fontSize: 12.5),
                  ),
                  value: _confirmChange,
                  onChanged: (value) =>
                      setState(() => _confirmChange = value ?? false),
                ),
              ],
              const SizedBox(height: 14),
              const Text(
                'Bank changes are verified with the payment provider before SHONAX stores them. Full account numbers are never shown back to you.',
                style: TextStyle(fontSize: 11.5, color: Color(0xFF67736C)),
              ),
              const SizedBox(height: 14),
              ElevatedButton(
                onPressed: _busy ? null : () => _save(account),
                child: _busy
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text('Save Payment Account'),
              ),
              const SizedBox(height: 24),
            ],
          ),
        );
      },
    );
  }
}

class _SecuritySection extends StatefulWidget {
  const _SecuritySection();

  @override
  State<_SecuritySection> createState() => _SecuritySectionState();
}

class _SecuritySectionState extends State<_SecuritySection> {
  late Future<MfaStatusData> _future;
  List<String> _codes = const [];
  bool _busy = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<MfaStatusData> _load({bool force = false}) =>
      AppScope.of(context).repository.mfaStatus(force: force);

  Future<void> _generateCodes() async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final codes =
          await AppScope.of(context).repository.generateRecoveryCodes();
      if (!mounted) return;
      setState(() {
        _codes = codes;
        _message = codes.isEmpty
            ? 'No recovery codes were issued.'
            : 'Store these codes somewhere safe. They are shown only now.';
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _message = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _disableMfa() async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await AppScope.of(context).repository.disableMfa();
      if (!mounted) return;
      setState(() {
        _codes = const [];
        _future = _load(force: true);
        _message = 'Two-step verification was turned off.';
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _message = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _confirmDisable() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Turn off two-step verification?'),
        content: const Text(
          'This makes your account less secure. Existing recovery codes will stop working.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Turn Off'),
          ),
        ],
      ),
    );
    if (confirmed == true) await _disableMfa();
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<MfaStatusData>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const LoadingView(message: 'Checking security settings…');
        }
        if (snapshot.hasError || !snapshot.hasData) {
          return ErrorView(
            message: 'Security settings could not be loaded.',
            onRetry: () => setState(() => _future = _load(force: true)),
          );
        }
        final status = snapshot.data!;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_message != null) SuccessBanner(message: _message!),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    InfoRow(
                      label: 'Two-step verification',
                      value: status.enabled ? 'Enabled' : 'Not enabled',
                    ),
                    InfoRow(label: 'Session level', value: status.aal.toUpperCase()),
                    InfoRow(
                      label: 'Connected methods',
                      value: '${status.factorCount}',
                    ),
                    InfoRow(
                      label: 'Recovery codes',
                      value: '${status.recoveryCodesRemaining} remaining',
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),
            if (_codes.isNotEmpty) ...[
              Card(
                color: ShonaxColors.orangeSoft,
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'New recovery codes',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: ShonaxColors.orangeStrong,
                        ),
                      ),
                      const SizedBox(height: 8),
                      ..._codes.map(
                        (code) => Padding(
                          padding: const EdgeInsets.symmetric(vertical: 2),
                          child: SelectableText(
                            code,
                            style: const TextStyle(
                              fontFamily: 'monospace',
                              fontSize: 14,
                              color: ShonaxColors.charcoal,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 14),
            ],
            OutlinedButton.icon(
              onPressed: _busy ? null : _generateCodes,
              icon: const Icon(Icons.key_outlined, size: 18),
              label: const Text('Generate New Recovery Codes'),
            ),
            const SizedBox(height: 10),
            if (status.enabled)
              OutlinedButton.icon(
                onPressed: _busy ? null : _confirmDisable,
                icon: Icon(Icons.shield_outlined, size: 18),
                label: const Text('Turn Off Two-Step Verification'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: ShonaxColors.danger,
                  side: const BorderSide(color: ShonaxColors.danger),
                ),
              ),
            const SizedBox(height: 16),
            const Text(
              'SHONAX never shows authenticator secrets. Verification is handled by Supabase Auth; recovery codes are hashed by the backend.',
              style: TextStyle(fontSize: 11.5, color: Color(0xFF67736C)),
            ),
            const SizedBox(height: 24),
          ],
        );
      },
    );
  }
}

class _NotificationsSection extends StatefulWidget {
  const _NotificationsSection();

  @override
  State<_NotificationsSection> createState() => _NotificationsSectionState();
}

class _NotificationsSectionState extends State<_NotificationsSection> {
  late Future<NotificationData> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<NotificationData> _load({bool force = false}) {
    final repository = AppScope.of(context).repository;
    if (force) repository.invalidate();
    return repository.notifications();
  }

  Future<void> _markRead(String id) async {
    try {
      await AppScope.of(context).repository.markNotificationRead(id);
      if (!mounted) return;
      setState(() => _future = _load(force: true));
    } on ApiException catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message)),
      );
    }
  }

  Future<void> _markAll() async {
    try {
      await AppScope.of(context).repository.markAllNotificationsRead();
      if (!mounted) return;
      setState(() => _future = _load(force: true));
    } on ApiException catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message)),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<NotificationData>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const LoadingView(message: 'Loading notifications…');
        }
        if (snapshot.hasError || !snapshot.hasData) {
          return ErrorView(
            message: 'Notifications could not be loaded.',
            onRetry: () => setState(() => _future = _load(force: true)),
          );
        }
        final data = snapshot.data!;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    '${data.unreadCount} unread of ${data.total}',
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: ShonaxColors.emerald,
                    ),
                  ),
                ),
                TextButton(
                  onPressed: data.unreadCount == 0 ? null : _markAll,
                  child: const Text('Mark all read'),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (data.items.isEmpty)
              const EmptyView(
                title: 'No notifications',
                message: 'Payment and account updates will appear here.',
                icon: Icons.notifications_none_rounded,
              )
            else
              ...data.items.map(
                (item) => Card(
                  margin: const EdgeInsets.only(bottom: 9),
                  child: ListTile(
                    contentPadding: const EdgeInsets.all(16),
                    leading: Container(
                      padding: const EdgeInsets.all(9),
                      decoration: BoxDecoration(
                        color: item.read
                            ? ShonaxColors.mist
                            : ShonaxColors.orangeSoft,
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        item.read
                            ? Icons.notifications_none_rounded
                            : Icons.notifications_active_outlined,
                        size: 18,
                        color: item.read
                            ? ShonaxColors.emerald
                            : ShonaxColors.orangeStrong,
                      ),
                    ),
                    title: Text(
                      item.title,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    subtitle: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const SizedBox(height: 4),
                        Text(item.body, style: const TextStyle(fontSize: 12)),
                        const SizedBox(height: 5),
                        Text(
                          DateFormatX.medium(item.createdAt),
                          style: const TextStyle(
                            fontSize: 10.5,
                            color: Color(0xFF8A948E),
                          ),
                        ),
                      ],
                    ),
                    trailing: item.read
                        ? null
                        : IconButton(
                            tooltip: 'Mark as read',
                            icon: const Icon(Icons.check_rounded, size: 18),
                            onPressed: () => _markRead(item.id),
                          ),
                  ),
                ),
              ),
            const SizedBox(height: 24),
          ],
        );
      },
    );
  }
}

class _PreferencesSection extends StatefulWidget {
  const _PreferencesSection();

  @override
  State<_PreferencesSection> createState() => _PreferencesSectionState();
}

class _PreferencesSectionState extends State<_PreferencesSection> {
  final _formKey = GlobalKey<FormState>();
  late Future<AccountSettingsData> _future;
  String _loadedKey = '';
  String _timezone = 'Africa/Lagos';
  String _theme = 'light';
  String _language = 'en';
  String _country = 'NG';
  String _dateFormat = 'system';
  String _currencyDisplay = 'symbol';
  bool _notificationsEnabled = true;
  late Map<String, bool> _prefs;
  bool _busy = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _prefs = <String, bool>{};
    _future = _load();
  }

  Future<AccountSettingsData> _load({bool force = false}) =>
      AppScope.of(context).repository.settings(force: force);

  void _apply(AccountSettingsData settings) {
    final key = '${settings.timezone}:${settings.updatedAt}';
    if (_loadedKey == key) return;
    _loadedKey = key;
    _timezone = settings.timezone;
    _theme = settings.theme;
    _language = settings.language;
    _country = settings.country;
    _dateFormat = settings.dateFormat;
    _currencyDisplay = settings.currencyDisplay;
    _notificationsEnabled = settings.notificationsEnabled;
    _prefs = <String, bool>{
      for (final key in const [
        'successfulPayments',
        'failedPayments',
        'pendingPayments',
        'paymentLinkActivity',
        'accountUpdates',
        'securityAlerts',
        'payoutAccount',
        'email',
        'inApp',
      ])
        key: boolean(settings.notificationPreferences, key, true),
    };
  }

  static const _notificationLabels = <(String, String)>[
    ('successfulPayments', 'Successful payments'),
    ('failedPayments', 'Failed payments'),
    ('pendingPayments', 'Pending payments'),
    ('paymentLinkActivity', 'Payment link activity'),
    ('accountUpdates', 'Account updates'),
    ('securityAlerts', 'Security alerts'),
    ('payoutAccount', 'Settlement account changes'),
    ('email', 'Email notifications'),
    ('inApp', 'In-app notifications'),
  ];

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final updated = await AppScope.of(context).repository.saveSettings({
        'payoutCurrency': 'NGN',
        'timezone': _timezone,
        'theme': _theme,
        'language': _language,
        'country': _country,
        'dateFormat': _dateFormat,
        'currencyDisplay': _currencyDisplay,
        'notificationsEnabled': _notificationsEnabled,
        'notificationPreferences': _prefs,
      });
      if (!mounted) return;
      _loadedKey = '';
      setState(() {
        _future = Future.value(updated);
        _message = 'Preferences saved.';
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _message = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<AccountSettingsData>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const LoadingView(message: 'Loading preferences…');
        }
        if (snapshot.hasError || !snapshot.hasData) {
          return ErrorView(
            message: 'Preferences could not be loaded.',
            onRetry: () => setState(() => _future = _load(force: true)),
          );
        }
        _apply(snapshot.data!);
        return Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_message != null) SuccessBanner(message: _message!),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const SectionTitle(title: 'Regional settings'),
                      const SizedBox(height: 10),
                      DropdownButtonFormField<String>(
                        initialValue: _timezone,
                        decoration: const InputDecoration(labelText: 'Timezone'),
                        items: const [
                          'Africa/Lagos',
                          'UTC',
                          'Europe/London',
                          'America/New_York',
                        ]
                            .map(
                              (value) => DropdownMenuItem<String>(
                                value: value,
                                child: Text(value),
                              ),
                            )
                            .toList(),
                        onChanged: (value) =>
                            setState(() => _timezone = value ?? _timezone),
                      ),
                      const SizedBox(height: 12),
                      DropdownButtonFormField<String>(
                        initialValue: _dateFormat,
                        decoration: const InputDecoration(labelText: 'Date format'),
                        items: const ['system', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']
                            .map(
                              (value) => DropdownMenuItem<String>(
                                value: value,
                                child: Text(value),
                              ),
                            )
                            .toList(),
                        onChanged: (value) =>
                            setState(() => _dateFormat = value ?? _dateFormat),
                      ),
                      const SizedBox(height: 12),
                      DropdownButtonFormField<String>(
                        initialValue: _currencyDisplay,
                        decoration: const InputDecoration(
                          labelText: 'Currency display',
                        ),
                        items: const [
                          DropdownMenuItem(value: 'symbol', child: Text('Symbol (₦)')),
                          DropdownMenuItem(value: 'code', child: Text('Code (NGN)')),
                        ],
                        onChanged: (value) => setState(
                          () => _currencyDisplay = value ?? _currencyDisplay,
                        ),
                      ),
                      const SizedBox(height: 12),
                      DropdownButtonFormField<String>(
                        initialValue: _theme,
                        decoration: const InputDecoration(labelText: 'Appearance'),
                        items: const [
                          DropdownMenuItem(value: 'light', child: Text('Light')),
                          DropdownMenuItem(value: 'dark', child: Text('Dark')),
                          DropdownMenuItem(value: 'system', child: Text('System')),
                        ],
                        onChanged: (value) => setState(() => _theme = value ?? _theme),
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Appearance is stored on your account. This release opens in light mode.',
                        style: TextStyle(fontSize: 11.5, color: Color(0xFF67736C)),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        title: const Text('Notifications enabled'),
                        value: _notificationsEnabled,
                        onChanged: (value) =>
                            setState(() => _notificationsEnabled = value),
                      ),
                      const Divider(),
                      ..._notificationLabels.map(
                        (entry) => SwitchListTile(
                          contentPadding: EdgeInsets.zero,
                          dense: true,
                          title: Text(
                            entry.$2,
                            style: const TextStyle(fontSize: 12.5),
                          ),
                          value: _prefs[entry.$1] ?? true,
                          onChanged: _notificationsEnabled
                              ? (value) => setState(
                                  () => _prefs[entry.$1] = value,
                                )
                              : null,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 18),
              ElevatedButton(
                onPressed: _busy ? null : _save,
                child: _busy
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text('Save Preferences'),
              ),
              const SizedBox(height: 24),
            ],
          ),
        );
      },
    );
  }
}

class _AboutSection extends StatelessWidget {
  const _AboutSection();

  Future<void> _open(Uri uri) async {
    if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
      // The caller stays on the About screen; no broken in-app link is shown.
      return;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 20),
        const BrandMark(height: 70),
        const SizedBox(height: 24),
        const Text(
          'Payments Made Simple.',
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w700,
            color: ShonaxColors.orange,
            letterSpacing: 1,
          ),
        ),
        const SizedBox(height: 10),
        const Text(
          'Create payment links, collect payments in Naira and follow every transaction from one dependable workspace.',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 13.5, height: 1.6, color: Color(0xFF67736C)),
        ),
        const SizedBox(height: 22),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                InfoRow(
                  label: 'Version',
                  value:
                      '${AppConfig.appVersion} (${AppConfig.appBuild})',
                ),
                InfoRow(label: 'Currency', value: 'Nigerian Naira (NGN)'),
                const InfoRow(
                  label: 'Payments',
                  value: 'Paystack hosted checkout',
                ),
                const InfoRow(label: 'Powered by', value: 'Royce'),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        const Text(
          'SHONAX never asks for card details inside the app. Payment confirmation, refunds and settlement records are determined by the backend.',
          style: TextStyle(fontSize: 12, height: 1.55, color: Color(0xFF67736C)),
        ),
        const SizedBox(height: 16),
        OutlinedButton.icon(
          onPressed: () => _open(Uri.parse('${AppConfig.siteUrl}/terms')),
          icon: const Icon(Icons.description_outlined, size: 18),
          label: const Text('Terms of Service'),
        ),
        const SizedBox(height: 10),
        OutlinedButton.icon(
          onPressed: () => _open(Uri.parse('${AppConfig.siteUrl}/privacy')),
          icon: const Icon(Icons.privacy_tip_outlined, size: 18),
          label: const Text('Privacy Policy'),
        ),
        const SizedBox(height: 28),
      ],
    );
  }
}
