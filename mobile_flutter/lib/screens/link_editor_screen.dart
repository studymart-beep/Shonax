library shonax_app.screens;

import 'package:flutter/material.dart';

import '../core/api_client.dart';
import '../core/app_scope.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import '../theme.dart';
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
  final _description = TextEditingController();
  final _amount = TextEditingController();
  final _expiresAt = ValueNotifier<DateTime?>(null);
  final _fields = ValueNotifier<List<PaymentLinkFieldData>>(<PaymentLinkFieldData>[]);
  bool _collectName = true;
  bool _collectEmail = true;
  bool _collectPhone = false;
  bool _busy = false;
  bool _loading = false;
  String? _error;

  bool get _editing => widget.linkId != null;

  @override
  void initState() {
    super.initState();
    if (_editing) _load();
  }

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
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
        _description.text = link.description ?? '';
        _amount.text = (link.amountMinor / 100).toStringAsFixed(2);
        _collectName = link.collectName;
        _collectEmail = link.collectEmail;
        _collectPhone = link.collectPhone;
        _expiresAt.value = link.expiresAt;
        _fields.value = link.customFields;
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
  }

  Map<String, dynamic> _payload({bool confirmImpact = false}) {
    final amountMinor = MoneyFormat.nairaToMinor(_amount.text);
    final payload = <String, dynamic>{
      'title': _title.text.trim(),
      'description': _description.text.trim().isEmpty
          ? null
          : _description.text.trim(),
      'amountMinor': amountMinor,
      'currency': 'NGN',
      'customFields': _fields.value.map((f) => f.toJson()).toList(),
      'collectName': _collectName,
      'collectEmail': true,
      'collectPhone': _collectPhone,
      'expiresAt': _expiresAt.value?.toUtc().toIso8601String(),
      if (confirmImpact) 'confirmHistoricalImpact': true,
    };
    if (_editing) {
      payload.remove('currency');
      payload.remove('collectEmail');
    }
    return payload;
  }

  Future<void> _save({bool confirmImpact = false}) async {
    if (!_formKey.currentState!.validate()) return;
    if (_expiresAt.value != null &&
        _expiresAt.value!.isBefore(DateTime.now())) {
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
      appBar: AppBar(title: Text(_editing ? 'Edit payment link' : 'New payment link')),
      body: _loading
          ? const LoadingView(message: 'Loading link…')
          : Form(
              key: _formKey,
              child: ListView(
                children: [
                  ResponsiveContainer(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_error != null) ErrorBanner(message: _error!),
                        AppTextField(
                          controller: _title,
                          label: 'Link title',
                          hint: 'e.g. July subscription',
                          prefixIcon: Icons.title_rounded,
                          maxLength: 160,
                          validator: (value) => value == null || value.trim().isEmpty
                              ? 'Enter a title.'
                              : null,
                        ),
                        const SizedBox(height: 12),
                        AppTextField(
                          controller: _description,
                          label: 'Description (optional)',
                          hint: 'What is this payment for?',
                          prefixIcon: Icons.notes_rounded,
                          maxLines: 3,
                          maxLength: 500,
                        ),
                        const SizedBox(height: 12),
                        AppTextField(
                          controller: _amount,
                          label: 'Amount (NGN)',
                          hint: '0.00',
                          prefixIcon: Icons.currency_exchange_rounded,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          validator: (value) {
                            final amount = MoneyFormat.nairaToMinor(value ?? '');
                            if (amount < 1) return 'Enter an amount greater than zero.';
                            return null;
                          },
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'SHONAX only accepts Nigerian Naira. The backend calculates all allocations.',
                          style: TextStyle(fontSize: 12, color: Color(0xFF67736C)),
                        ),
                        const SizedBox(height: 20),
                        const SectionTitle(title: 'Buyer details'),
                        const SizedBox(height: 8),
                        _SwitchRow(
                          label: 'Collect name',
                          value: _collectName,
                          onChanged: (value) => setState(() => _collectName = value),
                        ),
                        _SwitchRow(
                          label: 'Collect email',
                          value: _collectEmail,
                          enabled: false,
                          onChanged: (_) {},
                        ),
                        _SwitchRow(
                          label: 'Collect phone',
                          value: _collectPhone,
                          onChanged: (value) => setState(() => _collectPhone = value),
                        ),
                        const SizedBox(height: 20),
                        const SectionTitle(title: 'Custom checkout fields'),
                        const SizedBox(height: 8),
                        ValueListenableBuilder<List<PaymentLinkFieldData>>(
                          valueListenable: _fields,
                          builder: (context, fields, _) {
                            return Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                if (fields.isEmpty)
                                  Container(
                                    padding: const EdgeInsets.all(14),
                                    decoration: BoxDecoration(
                                      color: ShonaxColors.mist,
                                      borderRadius: BorderRadius.circular(14),
                                    ),
                                    child: const Text(
                                      'No custom fields. Add up to 40 fields if you need extra information at checkout.',
                                      style: TextStyle(fontSize: 12.5, color: Color(0xFF67736C)),
                                    ),
                                  )
                                else
                                  ...fields.asMap().entries.map(
                                        (entry) => ListTile(
                                          contentPadding: EdgeInsets.zero,
                                          title: Text(entry.value.label),
                                          subtitle: Text(
                                            '${statusLabel(entry.value.type)}${entry.value.required ? " · required" : ""}',
                                            style: const TextStyle(fontSize: 12),
                                          ),
                                          trailing: IconButton(
                                            icon: const Icon(Icons.delete_outline, size: 19),
                                            onPressed: () => _fields.value = <PaymentLinkFieldData>[
                                              ...fields.where((f) => f.id != entry.value.id),
                                            ],
                                          ),
                                        ),
                                      ),
                                const SizedBox(height: 8),
                                OutlinedButton.icon(
                                  onPressed: _addField,
                                  icon: const Icon(Icons.add_rounded, size: 19),
                                  label: const Text('Add custom field'),
                                ),
                              ],
                            );
                          },
                        ),
                        const SizedBox(height: 20),
                        const SectionTitle(title: 'Expiry'),
                        const SizedBox(height: 8),
                        ValueListenableBuilder<DateTime?>(
                          valueListenable: _expiresAt,
                          builder: (context, expires, _) => ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: const Icon(Icons.event_outlined,
                                color: ShonaxColors.emerald),
                            title: Text(
                              expires == null ? 'Never expires' : DateFormatX.medium(expires),
                            ),
                            trailing: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                TextButton(
                                  onPressed: _pickExpiry,
                                  child: const Text('Choose'),
                                ),
                                if (expires != null)
                                  IconButton(
                                    icon: const Icon(Icons.clear, size: 18),
                                    onPressed: () => _expiresAt.value = null,
                                  ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: 26),
                        ElevatedButton(
                          onPressed: _busy ? null : _save,
                          child: _busy
                              ? const SizedBox(
                                  height: 20,
                                  width: 20,
                                  child: CircularProgressIndicator(strokeWidth: 2),
                                )
                              : Text(_editing ? 'Save Changes' : 'Create Payment Link'),
                        ),
                        const SizedBox(height: 28),
                      ],
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}

class _SwitchRow extends StatelessWidget {
  const _SwitchRow({
    required this.label,
    required this.value,
    required this.onChanged,
    this.enabled = true,
  });

  final String label;
  final bool value;
  final bool enabled;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) => SwitchListTile(
        contentPadding: EdgeInsets.zero,
        title: Text(label, style: const TextStyle(fontSize: 14)),
        value: value,
        onChanged: enabled ? onChanged : null,
        subtitle: !enabled
            ? const Text(
                'Required for every payment receipt.',
                style: TextStyle(fontSize: 11.5),
              )
            : null,
      );
}

class _FieldDialog extends StatefulWidget {
  const _FieldDialog();

  @override
  State<_FieldDialog> createState() => _FieldDialogState();
}

class _FieldDialogState extends State<_FieldDialog> {
  final _label = TextEditingController();
  final _options = TextEditingController();
  String _type = 'text';
  bool _required = true;

  static const _types = <(String, String)>[
    ('text', 'Short text'),
    ('textarea', 'Long text'),
    ('email', 'Email'),
    ('tel', 'Phone'),
    ('number', 'Number'),
    ('date', 'Date'),
    ('select', 'Dropdown'),
    ('radio', 'Multiple choice'),
    ('checkbox', 'Checkboxes'),
    ('file', 'PDF upload'),
  ];

  @override
  void dispose() {
    _label.dispose();
    _options.dispose();
    super.dispose();
  }

  bool get _needsOptions =>
      _type == 'select' || _type == 'radio' || _type == 'checkbox';

  void _submit() {
    final label = _label.text.trim();
    if (label.isEmpty) return;
    final options = _options.text
        .split(',')
        .map((e) => e.trim())
        .where((e) => e.isNotEmpty)
        .toList();
    if (_needsOptions && options.isEmpty) return;
    final id = label
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9]+'), '_')
        .replaceAll(RegExp(r'^_+|_+$'), '')
        .isEmpty
        ? 'field'
        : label
            .toLowerCase()
            .replaceAll(RegExp(r'[^a-z0-9]+'), '_')
            .replaceAll(RegExp(r'^_+|_+$'), '');
    Navigator.of(context).pop(
      PaymentLinkFieldData(
        id: id.length > 60 ? id.substring(0, 60) : id,
        label: label,
        type: _type,
        required: _required,
        options: _needsOptions ? options : const <String>[],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: const Text('Add checkout field'),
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
              if (_needsOptions) ...[
                const SizedBox(height: 12),
                AppTextField(
                  controller: _options,
                  label: 'Options (comma separated)',
                  hint: 'Yes, No',
                ),
              ],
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
