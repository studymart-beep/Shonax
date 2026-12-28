import 'dart:async';

import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app_config.dart';
import 'core/api_client.dart';
import 'core/app_preferences.dart';
import 'core/app_scope.dart';
import 'core/app_update.dart';
import 'core/auth_service.dart';
import 'core/repository.dart';
import 'core/secure_storage.dart';
import 'core/security.dart';
import 'screens/auth_screens.dart';
import 'screens/checkout_screen.dart';
import 'screens/link_editor_screen.dart';
import 'screens/links_screen.dart';
import 'screens/more_screens.dart';
import 'screens/payouts_screen.dart';
import 'screens/reports_screen.dart';
import 'screens/shell.dart';
import 'screens/welcome_screen.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await Supabase.initialize(
    url: AppConfig.supabaseUrl,
    publishableKey: AppConfig.supabasePublishableKey,
    debug: false,
    authOptions: FlutterAuthClientOptions(
      localStorage: const SecureLocalStorage(),
      pkceAsyncStorage: const SecurePkceStorage(),
      detectSessionInUri: true,
      // Only the explicit auth callback should be consumed as a Supabase auth
      // session URL. Other deep links (checkout/payment-result) are handled by
      // the app router and must never be treated as auth callbacks.
      detectSessionInUriPredicate: isAuthCallbackUri,
    ),
  );

  final supabase = Supabase.instance.client;
  late final AppRepository repository;
  final api = ApiClient(
    supabase: supabase,
    onUnauthorized: () async {
      // Invalidate cached private data before/after sign-out so a 401 cannot
      // leave stale authenticated state behind.
      repository.invalidate();
      try {
        await supabase.auth.signOut(scope: SignOutScope.local);
      } catch (_) {
        // Local session removal is best-effort; auth state listeners will
        // still route the UI to the signed-out flow when session is gone.
      }
    },
  );
  repository = AppRepository(api);
  final preferences = AppPreferences();
  unawaited(preferences.load());
  final services = AppServices(
    api: api,
    repository: repository,
    auth: AuthService(supabase, repository),
    preferences: preferences,
  );

  runApp(ShonaxApp(services: services));
}

class ShonaxApp extends StatefulWidget {
  const ShonaxApp({super.key, required this.services});

  final AppServices services;

  @override
  State<ShonaxApp> createState() => _ShonaxAppState();
}

class _ShonaxAppState extends State<ShonaxApp> {
  bool _passwordRecovery = false;
  final _navigatorKey = GlobalKey<NavigatorState>();
  StreamSubscription<Uri>? _linkSubscription;
  StreamSubscription<AuthState>? _authSubscription;

  @override
  void initState() {
    super.initState();
    _authSubscription = widget.services.auth.authChanges.listen((state) {
      if (state.event == AuthChangeEvent.passwordRecovery && mounted) {
        setState(() => _passwordRecovery = true);
      }
    });
    _listenForLinks();
    WidgetsBinding.instance.addPostFrameCallback((_) => _checkForUpdate());
  }

  Future<void> _checkForUpdate() async {
    final info = await widget.services.updates.checkForUpdate();
    if (info == null || !mounted) return;
    final updateNow = await showAppUpdatePrompt(context, info);
    if (updateNow != true || !mounted) return;
    await runAppUpdateFlow(
      context,
      widget.services.updates,
      widget.services.installer,
      info,
    );
  }

  @override
  void dispose() {
    _linkSubscription?.cancel();
    _authSubscription?.cancel();
    super.dispose();
  }

  Future<void> _listenForLinks() async {
    AppLinks().getInitialLink().then(_openLink);
    _linkSubscription = AppLinks().uriLinkStream.listen(_openLink);
  }

  void _openLink(Uri? uri) {
    if (uri == null || !mounted) return;
    if (uri.scheme == AppConfig.authScheme) {
      if (uri.host == AppConfig.authCallbackHost ||
          uri.host == AppConfig.paymentResultHost) {
        return; // Supabase and the payment-status screen own these returns.
      }
      if (uri.host == AppConfig.checkoutHost) {
        final code = uri.pathSegments.where((s) => s.isNotEmpty).firstOrNull;
        if (code != null) {
          _navigatorKey.currentState?.pushNamed('/checkout/$code');
        }
        return;
      }
    }
    if (uri.scheme == 'https' &&
        uri.host == Uri.parse(AppConfig.siteUrl).host &&
        uri.pathSegments.length >= 2 &&
        uri.pathSegments[0] == 'p') {
      _navigatorKey.currentState?.pushNamed('/checkout/${uri.pathSegments[1]}');
    }
  }

  @override
  Widget build(BuildContext context) {
    return AppScope(
      services: widget.services,
      child: ValueListenableBuilder<ThemeMode>(
        valueListenable: widget.services.preferences.themeMode,
        builder: (context, themeMode, _) => MaterialApp(
          title: 'SHONAX',
          debugShowCheckedModeBanner: false,
          theme: AppTheme.light(),
          darkTheme: AppTheme.dark(),
          themeMode: themeMode,
          navigatorKey: _navigatorKey,
          home: AuthGate(
            services: widget.services,
            forcePasswordReset: _passwordRecovery,
            onPasswordResetDone: () =>
                setState(() => _passwordRecovery = false),
          ),
          onGenerateRoute: _onGenerateRoute,
        ),
      ),
    );
  }

  Route<dynamic> _onGenerateRoute(RouteSettings settings) {
    final uri = Uri.tryParse(settings.name ?? '') ?? Uri.parse('/');
    final segments = uri.pathSegments.where((s) => s.isNotEmpty).toList();
    final args = settings.arguments;

    Widget page;
    switch (segments) {
      case ['login']:
        page = const LoginScreen();
      case ['signup']:
        page = const SignupScreen();
      case ['forgot']:
        page = const ForgotPasswordScreen();
      case ['reset']:
        page = ResetPasswordScreen(
          onDone: () => setState(() => _passwordRecovery = false),
        );
      case ['verify']:
        page = VerifyEmailScreen(
          email: args is String
              ? args
              : args is Map
                  ? args['email']?.toString()
                  : null,
          info: args is Map ? args['info']?.toString() : null,
        );
      case ['mfa']:
        page = const MfaScreen();
      case ['links', 'new']:
        page = const LinkEditorScreen();
      case ['links']:
        page = const AppShell(initialTab: 1);
      case ['payments']:
        page = const AppShell(initialTab: 2);
      case ['payouts']:
        page = const PayoutsScreen();
      case ['reports']:
        page = const ReportsScreen();
      case ['more']:
        page = const AppShell(initialTab: 3);
      case ['checkout', final code]:
        page = CheckoutScreen(code: code);
      case ['payment-status', final reference]:
        page = PaymentStatusScreen(reference: reference);
      case ['settings', final section]:
        page = SettingsScreen(section: section);
      case ['links', final id, 'edit']:
        page = LinkEditorScreen(linkId: id);
      case ['links', final id]:
        page = LinkDetailScreen(linkId: id);
      case ['transactions', final id]:
        page = TransactionDetailScreen(transactionId: id);
      case ['dashboard']:
        page = const AppShell(initialTab: 0);
      default:
        page = const WelcomeScreen();
    }

    return MaterialPageRoute<dynamic>(
      settings: settings,
      builder: (_) => page,
      fullscreenDialog: args is Map && args['fullscreen'] == true,
    );
  }
}

class AuthGate extends StatefulWidget {
  const AuthGate({
    super.key,
    required this.services,
    required this.forcePasswordReset,
    required this.onPasswordResetDone,
  });

  final AppServices services;
  final bool forcePasswordReset;
  final VoidCallback onPasswordResetDone;

  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> {
  late final AuthService _auth = widget.services.auth;
  Session? _session;
  bool _checkingMfa = false;
  bool _needsMfa = false;
  String? _mfaCheckToken;
  StreamSubscription<AuthState>? _authSubscription;

  @override
  void initState() {
    super.initState();
    _session = _auth.session;
    _refreshAuthState();
    _authSubscription = _auth.authChanges.listen((state) {
      if (!mounted) return;
      setState(() => _session = state.session);
      _refreshAuthState();
    });
  }

  @override
  void dispose() {
    _authSubscription?.cancel();
    super.dispose();
  }

  void _refreshAuthState() {
    final session = _session;
    final token = session?.accessToken ?? 'none';
    if (session == null || session.user.emailConfirmedAt == null) {
      _mfaCheckToken = token;
      _needsMfa = false;
      _checkingMfa = false;
      return;
    }
    if (_mfaCheckToken == token) return;
    _mfaCheckToken = token;
    _checkingMfa = true;
    _needsMfa = false;
    _auth.needsMfa.then((value) {
      if (!mounted || _mfaCheckToken != token) return;
      setState(() {
        _needsMfa = value;
        _checkingMfa = false;
      });
    });
  }

  @override
  Widget build(BuildContext context) {
    if (widget.forcePasswordReset && _session != null) {
      return ResetPasswordScreen(onDone: widget.onPasswordResetDone);
    }
    final session = _session;
    if (session == null) {
      return const WelcomeScreen();
    }
    if (session.user.emailConfirmedAt == null) {
      return VerifyEmailScreen(email: session.user.email ?? 'your email');
    }
    if (_checkingMfa) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (_needsMfa) {
      return const MfaScreen();
    }
    return const AppShell(initialTab: 0);
  }
}
