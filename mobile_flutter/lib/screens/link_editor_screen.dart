library shonax_app.screens;

import 'package:flutter/material.dart';

import '../core/api_client.dart';
import '../core/app_scope.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/app_chrome.dart';
import '../widgets/common.dart';
import 'auth_screens.dart';

class LinkEditorScreen extends StatefulWidget {
  const LinkEditorScreen({super.key, this.linkId});

  final String? linkId;

  @override
  State<LinkEditorScreen> createState() => _LinkEditorScreenState();
}

class _LinkEditorScreenState extends State<LinkEditorScreen> {
  final _formKey = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _amount = TextEditingController();
  final _expiresAt = ValueNotifier<DateTime?>(null);
  final _fields = ValueNotifier<List<PaymentLinkFieldData>>(<PaymentLinkFieldData>[]);
  bool _showCustomFields = false;
  bool _busy = false;
  bool _loading = false;
  String? _error;
  int _unread = 0;

  bool get _editing => widget.linkId != null;
  bool _initialized = false;

  @override
  void initState() {
    super.initState();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initialized) {
      if (_editing) _load();
      AppScope.of(context).repository.notifications().then((data) {
        if (mounted) setState(() => _unread = data.unreadCount);
      }).catchError((_) {});
      _initialized = true;
    }
  }

  @override
  void dispose() {
    _title.dispose();
    _amount.dispose();
    _expiresAt.dispose();
    _fields.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final link = await AppScope.of(context).repository.paymentLink(widget.linkId!);
      if (!mounted) return;
      setState(() {
        _title.text = link.title;
        _amount.text = (link.amountMinor / 100).toStringAsFixed(2);
        _expiresAt.value = link.expiresAt;
        _fields.value = link.customFields;
        _showCustomFields = link.customFields.isNotEmpty;
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _pickExpiry() async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: _expiresAt.value?.isAfter(now) == true
          ? _expiresAt.value!
          : now.add(const Duration(days: 7)),
      firstDate: now,
      lastDate: now.add(const Duration(days: 365 * 3)),
      helpText: 'Link expiry date',
    );
    if (date != null) {
      _expiresAt.value = DateTime(date.year, date.month, date.day, 23, 59, 59);
    }
  }

  Future<void> _addField() async {
    final result = await showDialog<PaymentLinkFieldData>(
      context: context,
      builder: (dialogContext) => const _FieldDialog(),
    );
    if (result == null) return;
    if (_fields.value.length >= 40) {
      setState(() => _error = 'A link can have at most 40 custom fields.');
      return;
    }
    _fields.value = <PaymentLinkFieldData>[..._fields.value, result];
    setState(() => _showCustomFields = true);
  }

  Map<String, dynamic> _payload({bool confirmImpact = false}) {
    final amountMinor = MoneyFormat.nairaToMinor(_amount.text);
    final payload = <String, dynamic>{
      'title': _title.text.trim(),
      'amountMinor': amountMinor,
      'currency': 'NGN',
      'customFields': _fields.value.map((f) => f.toJson()).toList(),
      'expiresAt': _expiresAt.value?.toUtc().toIso8601String(),
      if (confirmImpact) 'confirmHistoricalImpact': true,
    };
    if (_editing) payload.remove('currency');
    return payload;
  }

  Future<void> _save({bool confirmImpact = false}) async {
    if (!_formKey.currentState!.validate()) return;
    if (_expiresAt.value != null && _expiresAt.value!.isBefore(DateTime.now())) {
      setState(() => _error = 'Choose a future expiry date.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final repository = AppScope.of(context).repository;
      final link = _editing
          ? await repository.updateLink(widget.linkId!, _payload(confirmImpact: confirmImpact))
          : await repository.createLink(_payload());
      if (!mounted) return;
      Navigator.of(context).pop(link);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(_editing
              ? 'Payment link updated.'
              : 'Payment link created. Share it with your customers.'),
        ),
      );
    } on ApiException catch (error) {
      if (!mounted) return;
      if (error.status == 409 &&
          error.code == 'confirm_historical_impact' &&
          !confirmImpact) {
        final confirmed = await showDialog<bool>(
          context: context,
          builder: (dialogContext) => AlertDialog(
            title: const Text('Confirm amount change'),
            content: const Text(
              'This link already has verified payments. The new amount will apply only to future payments. Existing records stay unchanged. Continue?',
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(dialogContext).pop(false),
                child: const Text('Cancel'),
              ),
              FilledButton(
                onPressed: () => Navigator.of(dialogContext).pop(true),
                child: const Text('Continue'),
              ),
            ],
          ),
        );
        if (confirmed == true) {
          await _save(confirmImpact: true);
          return;
        }
      }
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ShonaxColors.ivory,
      appBar: PreferredSize(
        preferredSize: const Size.fromHeight(72),
        child: SafeArea(
          bottom: false,
          child: AppHeader(
            displayName: AppScope.of(context).auth.email ?? 'SHONAX',
            unreadCount: _unread,
            onMenu: () => Navigator.of(context).pushNamed('/more'),
            onNotifications: () => Navigator.of(context).pushNamed('/settings/notifications'),
            onProfile: () => Navigator.of(context).pushNamed('/settings/profile'),
          ),
        ),
      ),
      bottomNavigationBar: const _CreateBottomNav(selected: 1),
      body: _loading
          ? const LoadingView(message: 'Loading link…')
          : SafeArea(
              top: false,
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 4, 20, 16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const FeatureBanner(
                          title: 'Create Payment Link',
                          subtitle: 'Collect payments with a simple link.',
                          icon: Icons.link_rounded,
                        ),
                        const SizedBox(height: 18),
                        Form(
                          key: _formKey,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              if (_error != null) ErrorBanner(message: _error!),
                              _FieldCard(
                                icon: Icons.inventory_2_outlined,
                                label: 'Product/Service Name *',
                                child: AppTextField(
                                  controller: _title,
                                  label: 'Product/Service Name',
                                  hint: 'e.g. Online Course, Product, Service',
                                  maxLength: 160,
                                  validator: (value) => value == null || value.trim().isEmpty
                                      ? 'Enter a product or service name.'
                                      : null,
                                ),
                              ),
                              const SizedBox(height: 12),
                              _FieldCard(
                                icon: Icons.currency_exchange_rounded,
                                label: 'Amount (₦) *',
                                child: AppTextField(
                                  controller: _amount,
                                  label: 'Amount in Naira',
                                  hint: 'Enter amount (e.g. 10,000)',
                                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                  validator: (value) {
                                    final amount = MoneyFormat.nairaToMinor(value ?? '');
                                    if (amount < 1) return 'Enter an amount greater than zero.';
                                    return null;
                                  },
                                ),
                              ),
                              const SizedBox(height: 12),
                              _FieldCard(
                                icon: Icons.checklist_rounded,
                                label: 'Custom Fields (Optional)',
                                subtitle: 'Add fields to collect more information',
                                trailing: Switch(
                                  value: _showCustomFields,
                                  onChanged: (value) => setState(() => _showCustomFields = value),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.stretch,
                                  children: [
                                    if (_showCustomFields) ...[
                                      const SizedBox(height: 10),
                                      OutlinedButton.icon(
                                        onPressed: _addField,
                                        icon: const Icon(Icons.add_rounded),
                                        label: const Text('Add Field'),
                                        style: OutlinedButton.styleFrom(
                                          backgroundColor: ShonaxColors.emeraldSoft,
                                          foregroundColor: ShonaxColors.emerald,
                                        ),
                                      ),
                                      ValueListenableBuilder<List<PaymentLinkFieldData>>(
                                        valueListenable: _fields,
                                        builder: (context, fields, _) => Column(
                                          children: fields.map(
                                            (field) => ListTile(
                                              contentPadding: EdgeInsets.zero,
                                              title: Text(field.label),
                                              subtitle: Text(
                                                field.type == 'number' ? 'Number' : 'Text',
                                                style: const TextStyle(fontSize: 11),
                                              ),
                                              trailing: IconButton(
                                                icon: const Icon(Icons.delete_outline, size: 18),
                                                onPressed: () => _fields.value = fields
                                                    .where((f) => f.id != field.id)
                                                    .toList(),
                                              ),
                                            ),
                                          ).toList(),
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              ),
                              const SizedBox(height: 12),
                              _FieldCard(
                                icon: Icons.event_outlined,
                                label: 'Link Expiry (Optional)',
                                subtitle: 'Set when this link should expire',
                                child: ValueListenableBuilder<DateTime?>(
                                  valueListenable: _expiresAt,
                                  builder: (context, expires, _) => AppTextField(
                                    controller: TextEditingController(
                                      text: expires == null
                                          ? ''
                                          : DateFormatX.medium(expires),
                                    ),
                                    label: 'Link expiry',
                                    hint: 'Select date (optional)',
                                    enabled: false,
                                    suffix: IconButton(
                                      onPressed: _pickExpiry,
                                      icon: const Icon(Icons.calendar_month_outlined),
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(height: 20),
                              ElevatedButton.icon(
                                onPressed: _busy ? null : _save,
                                style: ElevatedButton.styleFrom(
                                  padding: const EdgeInsets.symmetric(vertical: 14),
                                ),
                                icon: const Icon(Icons.link_rounded, size: 20),
                                label: Text(
                                  _busy
                                      ? 'Creating…'
                                      : _editing
                                          ? 'Save Changes'
                                          : 'Create Payment Link',
                                  style: const TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                              const SizedBox(height: 14),
                              Container(
                                padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 14),
                                decoration: BoxDecoration(
                                  color: ShonaxColors.emeraldSoft,
                                  borderRadius: BorderRadius.circular(14),
                                ),
                                child: const Row(
                                  children: [
                                    Icon(Icons.verified_user_outlined,
                                        size: 18, color: ShonaxColors.emerald),
                                    SizedBox(width: 10),
                                    Expanded(
                                      child: Text(
                                        'Secure and reliable payments with SHONAX.',
                                        style: TextStyle(
                                          fontSize: 12,
                                          color: ShonaxColors.emeraldStrong,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(height: 20),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}

class _FieldCard extends StatelessWidget {
  const _FieldCard({
    required this.icon,
    required this.label,
    required this.child,
    this.subtitle,
    this.trailing,
  });

  final IconData icon;
  final String label;
  final String? subtitle;
  final Widget? trailing;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: ShonaxColors.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(icon, color: ShonaxColors.emerald, size: 22),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      label,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: ShonaxColors.charcoal,
                      ),
                    ),
                    if (subtitle != null)
                      Text(
                        subtitle!,
                        style: const TextStyle(fontSize: 11.5, color: Color(0xFF67736C)),
                      ),
                  ],
                ),
              ),
              if (trailing != null) trailing!,
            ],
          ),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}

class _CreateBottomNav extends StatelessWidget {
  const _CreateBottomNav({required this.selected});

  final int selected;

  void _go(BuildContext context, String route) {
    Navigator.of(context).pushNamedAndRemoveUntil(route, (_) => false);
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(color: ShonaxColors.emerald),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: 64,
          child: Row(
            children: [
              Expanded(
                child: _NavItem(
                  icon: Icons.home_rounded,
                  label: 'Dashboard',
                  active: selected == 0,
                  onTap: () => _go(context, '/dashboard'),
                ),
              ),
              Expanded(
                child: _NavItem(
                  icon: Icons.link_rounded,
                  label: 'Links',
                  active: selected == 1,
                  onTap: () => _go(context, '/links'),
                ),
              ),
              Expanded(
                child: _NavItem(
                  icon: Icons.receipt_long_outlined,
                  label: 'Payments',
                  active: selected == 2,
                  onTap: () => _go(context, '/payments'),
                ),
              ),
              Expanded(
                child: _NavItem(
                  icon: Icons.more_horiz_rounded,
                  label: 'More',
                  active: selected == 3,
                  onTap: () => _go(context, '/more'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _NavItem extends StatelessWidget {
  const _NavItem({
    required this.icon,
    required this.label,
    required this.active,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(
            icon,
            color: active ? ShonaxColors.orange : Colors.white,
            size: 22,
          ),
          const SizedBox(height: 3),
          Text(
            label,
            style: TextStyle(
              color: active ? ShonaxColors.orange : Colors.white,
              fontSize: 11,
              fontWeight: active ? FontWeight.w700 : FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }
}

class _FieldDialog extends StatefulWidget {
  const _FieldDialog();

  @override
  State<_FieldDialog> createState() => _FieldDialogState();
}

class _FieldDialogState extends State<_FieldDialog> {
  final _label = TextEditingController();
  // Only Text and Number are supported custom-field types.
  String _type = 'text';
  bool _required = true;

  static const _types = <(String, String)>[
    ('text', 'Text'),
    ('number', 'Number'),
  ];

  @override
  void dispose() {
    _label.dispose();
    super.dispose();
  }

  void _submit() {
    final label = _label.text.trim();
    if (label.isEmpty) return;
    final id = label
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9]+'), '_')
        .replaceAll(RegExp(r'^_+|_+$'), '');
    final fieldId = id.isEmpty ? 'field' : id;
    Navigator.of(context).pop(
      PaymentLinkFieldData(
        id: fieldId.length > 60 ? fieldId.substring(0, 60) : fieldId,
        label: label,
        type: _type,
        required: _required,
      ),
    );
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: const Text('Add custom field'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              AppTextField(controller: _label, label: 'Field label'),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _type,
                decoration: const InputDecoration(labelText: 'Field type'),
                items: _types
                    .map((type) => DropdownMenuItem(
                          value: type.$1,
                          child: Text(type.$2),
                        ))
                    .toList(),
                onChanged: (value) => setState(() => _type = value ?? 'text'),
              ),
              const SizedBox(height: 8),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Required'),
                value: _required,
                onChanged: (value) => setState(() => _required = value),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Cancel'),
          ),
          FilledButton(onPressed: _submit, child: const Text('Add field')),
        ],
      );
}
