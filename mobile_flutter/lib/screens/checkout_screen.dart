library shonax_app.screens;

import 'dart:async';

import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:uuid/uuid.dart';

import '../app_config.dart';
import '../core/api_client.dart';
import '../core/app_scope.dart';
import '../core/file_share.dart';
import '../core/formatters.dart';
import '../core/security.dart';
import '../models/models.dart';
import 'auth_screens.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// Customer-facing checkout. The form only collects merchant-configured
/// answers. Card details and payment confirmation never touch this app:
/// checkout happens on Paystack's hosted page and the backend is authoritative.
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key, required this.code});

  final String code;

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _answers = <String, TextEditingController>{};
  final _choices = <String, List<String>>{};

  late Future<void> _loadFuture;
  PublicPaymentLinkData? _link;
  FxQuoteData? _quote;
  String? _error;
  bool _submitting = false;
  bool _initialized = false;

  @override
  void initState() {
    super.initState();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initialized) {
      _loadFuture = _load();
      _initialized = true;
    }
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _phone.dispose();
    for (final controller in _answers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final repository = AppScope.of(context).repository;
      final link = await repository.publicLink(widget.code);
      final quote = await repository.quote(widget.code);
      if (!mounted) return;
      setState(() {
        _link = link;
        _quote = quote;
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    }
  }

  bool get _checkoutBlocked {
    final link = _link;
    if (link == null) return true;
    if (link.status != 'active') return true;
    if (!link.currencySupported || !link.providerConfigured) return true;
    if (!link.payoutReady || !link.checkoutAvailable) return true;
    return false;
  }

  String get _blockedMessage {
    final link = _link;
    if (link == null) return 'This payment link is unavailable.';
    if (link.status != 'active') return 'This payment link is no longer active.';
    if (!link.currencySupported) {
      return 'This link uses a currency SHONAX no longer accepts.';
    }
    if (!link.payoutReady || !link.providerConfigured) {
      return 'This merchant is not ready to receive payments yet.';
    }
    return 'Checkout is currently unavailable for this link.';
  }

  List<String> _selected(String fieldId) => _choices[fieldId] ?? const <String>[];

  Map<String, dynamic> _collectAnswers(PublicPaymentLinkData link) {
    final answers = <String, dynamic>{};
    for (final field in link.customFields) {
      if (field.type == 'checkbox') {
        final values = _selected(field.id);
        if (values.isNotEmpty) answers[field.id] = values;
      } else if (field.type == 'select' || field.type == 'radio') {
        final values = _selected(field.id);
        if (values.isNotEmpty) answers[field.id] = values.first;
      } else {
        final value = _answers[field.id]?.text.trim() ?? '';
        if (value.isNotEmpty) answers[field.id] = value;
      }
    }
    return answers;
  }

  String? _validateField(PaymentLinkFieldData field) {
    if (!field.required) return null;
    if (field.type == 'checkbox' || field.type == 'select' || field.type == 'radio') {
      return _selected(field.id).isEmpty ? 'Choose an option.' : null;
    }
    if (field.type == 'file') {
      return 'Uploads are not available in the mobile checkout yet. Use the website for this link.';
    }
    final value = _answers[field.id]?.text.trim() ?? '';
    if (value.isEmpty) return 'This field is required.';
    if (field.type == 'email' && !value.contains('@')) {
      return 'Enter a valid email address.';
    }
    return null;
  }

  Future<void> _submit(PublicPaymentLinkData link, FxQuoteData quote) async {
    if (!_formKey.currentState!.validate()) return;
    final hasRequiredUpload = link.customFields.any(
      (field) => field.type == 'file' && field.required,
    );
    if (hasRequiredUpload) {
      setState(() => _error =
          'This link requires a document upload. Please complete payment on the SHONAX website.');
      return;
    }
    if (quote.estimatedTotalMinor != null &&
        quote.expiresAt != null &&
        quote.expiresAt!.isBefore(DateTime.now())) {
      setState(() => _error = 'The quoted amount expired. Refreshing it now.');
      await _load();
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });
    final idempotencyKey = const Uuid().v4();
    try {
      final checkout = await AppScope.of(context).repository.initializeCheckout(
            widget.code,
            email: _email.text.trim(),
            name: _name.text.trim().isEmpty ? null : _name.text.trim(),
            phone: _phone.text.trim().isEmpty ? null : _phone.text.trim(),
            fxQuoteId: quote.id,
            answers: _collectAnswers(link),
            idempotencyKey: idempotencyKey,
          );
      if (!mounted) return;
      final destination = Uri.tryParse(checkout.checkoutUrl);
      if (destination == null || !isAllowedCheckoutUrl(checkout.checkoutUrl)) {
        throw const ApiException(
          message: 'The payment provider did not return a valid secure checkout URL.',
          code: 'invalid_checkout_url',
        );
      }
      final launched = await launchUrl(
        destination,
        mode: LaunchMode.externalApplication,
      );
      if (!mounted) return;
      if (!launched) {
        setState(() => _error = 'Could not open the secure checkout page.');
        return;
      }
      await Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (_) =>
              PaymentStatusScreen(reference: checkout.reference),
        ),
      );
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Secure checkout')),
      body: FutureBuilder<void>(
        future: _loadFuture,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting &&
              _link == null) {
            return const LoadingView(message: 'Preparing secure checkout…');
          }
          if (snapshot.hasError || (_error != null && _link == null)) {
            return ErrorView(
              message: _error ?? 'Checkout could not be prepared.',
              onRetry: () => setState(() => _loadFuture = _load()),
            );
          }
          final link = _link;
          final quote = _quote;
          if (link == null || quote == null) {
            return const ErrorView(message: 'Checkout details are unavailable.');
          }
          if (_checkoutBlocked) {
            return ErrorView(
              message: _blockedMessage,
              onRetry: () => setState(() => _loadFuture = _load()),
            );
          }
          return RefreshIndicator(
            onRefresh: _load,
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
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                link.title,
                                style: const TextStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w800,
                                  color: ShonaxColors.emerald,
                                ),
                              ),
                              if (link.description != null) ...[
                                const SizedBox(height: 6),
                                Text(link.description!,
                                    style: const TextStyle(fontSize: 13)),
                              ],
                              const SizedBox(height: 16),
                              Text(
                                MoneyFormat.minor(
                                  quote.convertedAmountMinor,
                                  quote.targetCurrency,
                                ),
                                style: const TextStyle(
                                  fontSize: 28,
                                  fontWeight: FontWeight.w800,
                                  color: ShonaxColors.emeraldStrong,
                                ),
                              ),
                              if (quote.estimatedProcessingFeeMinor != null) ...[
                                const SizedBox(height: 4),
                                Text(
                                  'Estimated processing fee: ${MoneyFormat.minor(quote.estimatedProcessingFeeMinor!, quote.targetCurrency)}',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: Color(0xFF67736C),
                                  ),
                                ),
                              ],
                              if (quote.estimatedTotalMinor != null) ...[
                                const SizedBox(height: 4),
                                Text(
                                  'Estimated total at checkout: ${MoneyFormat.minor(quote.estimatedTotalMinor!, quote.targetCurrency)}',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: Color(0xFF67736C),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 18),
                      const SectionTitle(
                        title: 'Your details',
                        subtitle: 'These are sent to the merchant with your payment.',
                      ),
                      const SizedBox(height: 10),
                      Form(
                        key: _formKey,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            if (_error != null) ErrorBanner(message: _error!),
                            if (link.collectName)
                              _Field(
                                controller: _name,
                                label: 'Full name',
                                icon: Icons.person_outline,
                                required: true,
                              ),
                            if (link.collectEmail) ...[
                              const SizedBox(height: 12),
                              _Field(
                                controller: _email,
                                label: 'Email address',
                                icon: Icons.mail_outline_rounded,
                                keyboardType: TextInputType.emailAddress,
                                required: true,
                                validator: (value) => value == null ||
                                        !value.contains('@')
                                    ? 'Enter a valid email address.'
                                    : null,
                              ),
                            ],
                            if (link.collectPhone) ...[
                              const SizedBox(height: 12),
                              _Field(
                                controller: _phone,
                                label: 'Phone number',
                                icon: Icons.phone_outlined,
                                keyboardType: TextInputType.phone,
                                required: true,
                              ),
                            ],
                            for (final field in link.customFields) ...[
                              const SizedBox(height: 12),
                              _CustomField(
                                field: field,
                                controller: _answers.putIfAbsent(
                                  field.id,
                                  () => TextEditingController(),
                                ),
                                selected: _selected(field.id),
                                onChanged: (value) {
                                  if (field.type == 'checkbox') {
                                    final current =
                                        List<String>.from(_selected(field.id));
                                    if (current.contains(value)) {
                                      current.remove(value);
                                    } else {
                                      current.add(value);
                                    }
                                    _choices[field.id] = current;
                                  } else {
                                    _choices[field.id] = <String>[value];
                                  }
                                },
                                validator: () => _validateField(field),
                              ),
                            ],
                            const SizedBox(height: 22),
                            Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: ShonaxColors.emeraldSoft,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: const Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Icon(Icons.lock_outline_rounded,
                                      size: 17, color: ShonaxColors.emerald),
                                  SizedBox(width: 9),
                                  Expanded(
                                    child: Text(
                                      'You will be taken to Paystack’s secure hosted page to complete payment. SHONAX never sees or stores your card details.',
                                      style: TextStyle(
                                        fontSize: 12,
                                        height: 1.5,
                                        color: ShonaxColors.emeraldStrong,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 18),
                            ElevatedButton.icon(
                              onPressed: _submitting
                                  ? null
                                  : () => _submit(link, quote),
                              icon: const Icon(Icons.open_in_new_rounded, size: 18),
                              label: _submitting
                                  ? const SizedBox(
                                      height: 20,
                                      width: 20,
                                      child: CircularProgressIndicator(strokeWidth: 2),
                                    )
                                  : const Text('Continue to Secure Payment'),
                            ),
                            const SizedBox(height: 24),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _Field extends StatelessWidget {
  const _Field({
    required this.controller,
    required this.label,
    required this.icon,
    this.keyboardType,
    this.required = false,
    this.validator,
  });

  final TextEditingController controller;
  final String label;
  final IconData icon;
  final TextInputType? keyboardType;
  final bool required;
  final String? Function(String?)? validator;

  @override
  Widget build(BuildContext context) => TextFormField(
        controller: controller,
        keyboardType: keyboardType,
        validator: validator ??
            (required
                ? (value) => value == null || value.trim().isEmpty
                    ? 'This field is required.'
                    : null
                : null),
        decoration: InputDecoration(
          labelText: required ? '$label *' : label,
          prefixIcon: Icon(icon, size: 20),
        ),
      );
}

class _CustomField extends StatelessWidget {
  const _CustomField({
    required this.field,
    required this.controller,
    required this.selected,
    required this.onChanged,
    required this.validator,
  });

  final PaymentLinkFieldData field;
  final TextEditingController controller;
  final List<String> selected;
  final ValueChanged<String> onChanged;
  final String? Function() validator;

  @override
  Widget build(BuildContext context) {
    final label = field.required ? '${field.label} *' : field.label;
    if (field.type == 'select' || field.type == 'radio') {
      return FormField<String>(
        initialValue: null,
        validator: (_) => validator(),
        builder: (state) => Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: field.options.map((option) {
                final value = field.type == 'radio' ? option : option;
                return ChoiceChip(
                  label: Text(option),
                  selected: selected.contains(value),
                  onSelected: (_) {
                    onChanged(option);
                    state.didChange(option);
                  },
                );
              }).toList(),
            ),
            if (state.hasError)
              Padding(
                padding: const EdgeInsets.only(top: 5),
                child: Text(
                  state.errorText ?? '',
                  style: const TextStyle(fontSize: 12, color: ShonaxColors.danger),
                ),
              ),
          ],
        ),
      );
    }
    if (field.type == 'checkbox') {
      return FormField<List<String>>(
        initialValue: const <String>[],
        validator: (_) => validator(),
        builder: (state) => Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
            const SizedBox(height: 6),
            ...field.options.map(
              (option) => CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(option, style: const TextStyle(fontSize: 13)),
                value: selected.contains(option),
                onChanged: (checked) {
                  onChanged(option);
                  state.didChange(List<String>.from(selected));
                },
              ),
            ),
            if (state.hasError)
              Text(
                state.errorText ?? '',
                style: const TextStyle(fontSize: 12, color: ShonaxColors.danger),
              ),
          ],
        ),
      );
    }
    if (field.type == 'file') {
      return Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: ShonaxColors.orangeSoft,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Text(
          '$label: document upload is only available on the SHONAX website.',
          style: const TextStyle(fontSize: 12.5, color: ShonaxColors.orangeStrong),
        ),
      );
    }
    return TextFormField(
      controller: controller,
      minLines: field.type == 'textarea' ? 3 : 1,
      maxLines: field.type == 'textarea' ? 5 : 1,
      keyboardType: field.type == 'email'
          ? TextInputType.emailAddress
          : field.type == 'tel'
              ? TextInputType.phone
              : field.type == 'number'
                  ? const TextInputType.numberWithOptions(decimal: true)
                  : field.type == 'date'
                      ? TextInputType.datetime
                      : null,
      validator: (_) => validator(),
      decoration: InputDecoration(
        labelText: label,
        hintText: field.placeholder,
        helperText: field.description,
        helperMaxLines: 2,
      ),
    );
  }
}

/// Shows the backend-confirmed status of a hosted checkout. The URL returned
/// from the payment provider is never treated as proof of payment.
class PaymentStatusScreen extends StatefulWidget {
  const PaymentStatusScreen({super.key, required this.reference});

  final String reference;

  @override
  State<PaymentStatusScreen> createState() => _PaymentStatusScreenState();
}

class _PaymentStatusScreenState extends State<PaymentStatusScreen> {
  PaymentStatusData? _status;
  String? _error;
  bool _checking = true;
  bool _verifying = false;
  Timer? _poll;
  StreamSubscription<Uri>? _linkSubscription;
  final Set<String> _verifiedReferences = <String>{};

  bool _initialized = false;

  @override
  void initState() {
    super.initState();
    _poll = Timer.periodic(const Duration(seconds: 6), (_) {
      if (_status?.isTerminal == true) {
        _poll?.cancel();
        return;
      }
      _refresh(silent: true);
    });
    _listenForReturn();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initialized) {
      _refresh();
      _initialized = true;
    }
  }

  @override
  void dispose() {
    _poll?.cancel();
    _linkSubscription?.cancel();
    super.dispose();
  }

  Future<void> _listenForReturn() async {
    _handleReturnUri(await AppLinks().getInitialLink());
    _linkSubscription = AppLinks().uriLinkStream.listen(_handleReturnUri);
  }

  void _handleReturnUri(Uri? uri) {
    if (uri == null) return;
    if (uri.scheme != AppConfig.authScheme ||
        uri.host != AppConfig.paymentResultHost) {
      return;
    }
    final reference = uri.queryParameters['reference'] ??
        uri.pathSegments.where((s) => s.isNotEmpty).lastOrNull;
    if (reference == null || reference.isEmpty) return;
    final returnedStatus = uri.queryParameters['status'];
    if (reference != widget.reference &&
        (returnedStatus == null || returnedStatus.isEmpty)) {
      return;
    }
    _verify(reference);
  }

  Future<void> _refresh({bool silent = false}) async {
    if (!silent && mounted) setState(() => _checking = true);
    try {
      final status = await AppScope.of(context)
          .repository
          .paymentStatus(widget.reference);
      if (!mounted) return;
      setState(() {
        _status = status;
        _error = null;
        _checking = false;
      });
      if (status.isTerminal) _poll?.cancel();
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _checking = false;
        if (!silent) _error = error.message;
      });
    }
  }

  Future<void> _verify([String? reference]) async {
    final target = reference ?? widget.reference;
    if (_verifying || _verifiedReferences.contains(target)) return;
    _verifiedReferences.add(target);
    setState(() {
      _verifying = true;
      _error = null;
    });
    try {
      final status = await AppScope.of(context).repository.verifyPayment(target);
      if (!mounted) return;
      setState(() {
        _status = status;
        _verifying = false;
      });
      _poll?.cancel();
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _verifying = false;
        _error = error.message;
      });
    }
  }

  Future<void> _shareReceipt() async {
    try {
      final file = await AppScope.of(context).repository.receipt(widget.reference);
      await shareDownloadedFile(file, subject: 'SHONAX payment receipt');
    } on ApiException catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message)),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = _status;
    return Scaffold(
      appBar: AppBar(title: const Text('Payment status')),
      body: RefreshIndicator(
        onRefresh: () => _refresh(),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            ResponsiveContainer(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const SizedBox(height: 20),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(22),
                      child: Column(
                        children: [
                          Icon(
                            status == null
                                ? Icons.hourglass_top_rounded
                                : status.isSuccessful
                                    ? Icons.check_circle_outline_rounded
                                    : status.isTerminal
                                        ? Icons.cancel_outlined
                                        : Icons.schedule_rounded,
                            size: 46,
                            color: status == null
                                ? ShonaxColors.warning
                                : status.isSuccessful
                                    ? ShonaxColors.success
                                    : status.isTerminal
                                        ? ShonaxColors.danger
                                        : ShonaxColors.emerald,
                          ),
                          const SizedBox(height: 14),
                          Text(
                            status == null
                                ? 'Checking payment…'
                                : statusLabel(status.status),
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w800,
                              color: ShonaxColors.emerald,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            'Reference ${shortReference(widget.reference)}',
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: Color(0xFF67736C),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 18),
                  if (_error != null) ErrorBanner(message: _error!),
                  if (_checking && status == null)
                    const LoadingView(message: 'Asking SHONAX for the latest status…')
                  else if (status != null) ...[
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          children: [
                            InfoRow(
                              label: 'Amount requested',
                              value: MoneyFormat.minor(status.amountMinor, status.currency),
                            ),
                            if (status.chargedAmountMinor != null)
                              InfoRow(
                                label: 'Amount charged',
                                value: MoneyFormat.minor(
                                  status.chargedAmountMinor!,
                                  status.currency,
                                ),
                              ),
                            InfoRow(
                              label: 'Payment link',
                              value: status.paymentLinkTitle ?? '—',
                            ),
                            InfoRow(
                              label: 'Verified',
                              value: status.verifiedAt == null
                                  ? 'Not yet verified'
                                  : DateFormatX.medium(status.verifiedAt),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'SHONAX records are the source of truth. If the provider page says payment succeeded but this screen still shows pending, the webhook has not been reconciled yet.',
                      style: TextStyle(fontSize: 12.5, height: 1.5, color: Color(0xFF67736C)),
                    ),
                  ],
                  const SizedBox(height: 22),
                  OutlinedButton.icon(
                    onPressed: _verifying ? null : () => _verify(),
                    icon: const Icon(Icons.refresh_rounded, size: 18),
                    label: Text(
                      _verifying ? 'Verifying with SHONAX…' : 'Verify With SHONAX',
                    ),
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed: status == null || !status.isSuccessful
                        ? null
                        : _shareReceipt,
                    icon: const Icon(Icons.receipt_long_outlined, size: 18),
                    label: const Text('Share Receipt'),
                  ),
                  const SizedBox(height: 10),
                  TextButton(
                    onPressed: () => Navigator.of(context)
                        .pushNamedAndRemoveUntil('/dashboard', (_) => false),
                    child: const Text('Back to Dashboard'),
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
