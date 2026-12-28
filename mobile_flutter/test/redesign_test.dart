import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:shonax_app/app_config.dart';
import 'package:shonax_app/core/app_preferences.dart';
import 'package:shonax_app/screens/auth_screens.dart';
import 'package:shonax_app/screens/more_screens.dart';
import 'package:shonax_app/theme.dart';

void main() {
  group('AppPreferences theme persistence', () {
    test('defaults to light and persists the selected mode', () async {
      final store = <String, String>{};
      final prefs = AppPreferences(
        read: (key) async => store[key],
        write: (key, value) async => store[key] = value,
      );

      expect(prefs.themeMode.value, ThemeMode.light);

      await prefs.setThemeMode(ThemeMode.dark);
      expect(prefs.themeMode.value, ThemeMode.dark);
      expect(store['shonax.theme.mode'], 'dark');

      final reloaded = AppPreferences(
        read: (key) async => store[key],
        write: (key, value) async => store[key] = value,
      );
      await reloaded.load();
      expect(reloaded.themeMode.value, ThemeMode.dark);
    });

    test('parses backend values and falls back to light', () {
      expect(AppPreferences.parseThemeMode('dark'), ThemeMode.dark);
      expect(AppPreferences.parseThemeMode('system'), ThemeMode.system);
      expect(AppPreferences.parseThemeMode('light'), ThemeMode.light);
      expect(AppPreferences.parseThemeMode(null), ThemeMode.light);
      expect(AppPreferences.parseThemeMode('unknown'), ThemeMode.light);
      expect(AppPreferences.themeModeName(ThemeMode.dark), 'dark');
    });
  });

  test('light and dark themes expose expected brightness', () {
    expect(AppTheme.light().brightness, Brightness.light);
    expect(AppTheme.dark().brightness, Brightness.dark);
  });

  testWidgets('About screen uses verified wording and real version',
      (tester) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        darkTheme: AppTheme.dark(),
        home: const SettingsScreen(section: 'about'),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('About SHONAX'), findsOneWidget);
    expect(find.text('Authenticated Access'), findsOneWidget);
    expect(find.text('Payment Records'), findsOneWidget);
    expect(find.textContaining(AppConfig.appVersion), findsWidgets);
    expect(find.textContaining('Bank-Level'), findsNothing);
    expect(find.textContaining('Real-Time'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Forgot password validates email before any auth call',
      (tester) async {
    tester.view.physicalSize = const Size(320, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: const ForgotPasswordScreen(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Forgot Password'), findsOneWidget);
    expect(find.text('Reset Your Password'), findsOneWidget);
    expect(find.text('Send Reset Link'), findsOneWidget);
    expect(tester.takeException(), isNull);

    await tester.ensureVisible(find.text('Send Reset Link'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Send Reset Link'));
    await tester.pumpAndSettle();
    expect(find.text('Enter your email address.'), findsOneWidget);

    await tester.enterText(find.byType(TextField).first, 'not-an-email');
    await tester.tap(find.text('Send Reset Link'));
    await tester.pumpAndSettle();
    expect(find.text('Enter a valid email address.'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Forgot password renders in dark mode without overflow',
      (tester) async {
    tester.view.physicalSize = const Size(360, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.dark(),
        home: const ForgotPasswordScreen(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Back to Login'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
