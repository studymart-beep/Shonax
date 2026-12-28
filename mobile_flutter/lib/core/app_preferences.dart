import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

typedef PreferenceReader = Future<String?> Function(String key);
typedef PreferenceWriter = Future<void> Function(String key, String value);

const _themeModeKey = 'shonax.theme.mode';

FlutterSecureStorage _defaultStorage() => FlutterSecureStorage(
      aOptions: const AndroidOptions(),
      iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock),
    );

/// Device-local application preferences that must take effect immediately
/// (currently the theme mode). Values are kept in the same secure storage
/// used for the session; the account-level theme setting on the backend is
/// kept in sync by the Preferences screen. Light is the default.
class AppPreferences {
  AppPreferences({PreferenceReader? read, PreferenceWriter? write})
      : _read = read ?? ((key) => _defaultStorage().read(key: key)),
        _write = write ?? ((key, value) => _defaultStorage().write(key: key, value: value));

  final PreferenceReader _read;
  final PreferenceWriter _write;

  final ValueNotifier<ThemeMode> themeMode = ValueNotifier<ThemeMode>(ThemeMode.light);

  static ThemeMode parseThemeMode(String? value) => switch (value) {
        'dark' => ThemeMode.dark,
        'system' => ThemeMode.system,
        _ => ThemeMode.light,
      };

  static String themeModeName(ThemeMode mode) => switch (mode) {
        ThemeMode.dark => 'dark',
        ThemeMode.system => 'system',
        ThemeMode.light => 'light',
      };

  Future<void> load() async {
    try {
      themeMode.value = parseThemeMode(await _read(_themeModeKey));
    } catch (_) {
      themeMode.value = ThemeMode.light;
    }
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    themeMode.value = mode;
    try {
      await _write(_themeModeKey, themeModeName(mode));
    } catch (_) {
      // The in-memory choice still applies for this session.
    }
  }

  /// Applies a backend account theme value (`light`/`dark`/`system`).
  Future<void> applyBackendTheme(String? value) =>
      setThemeMode(parseThemeMode(value));
}
