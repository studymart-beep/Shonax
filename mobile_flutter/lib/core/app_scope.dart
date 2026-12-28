library shonax_app.core;

import 'package:flutter/widgets.dart';

import 'api_client.dart';
import 'app_preferences.dart';
import 'app_update.dart';
import 'auth_service.dart';
import 'repository.dart';

class AppServices {
  AppServices({
    required this.api,
    required this.repository,
    required this.auth,
    AppPreferences? preferences,
    AppUpdateService? updates,
    AppUpdateInstaller? installer,
  })  : preferences = preferences ?? AppPreferences(),
        updates = updates ?? AppUpdateService(),
        installer = installer ?? const AppUpdateInstaller();

  final ApiClient api;
  final AppRepository repository;
  final AuthService auth;
  final AppPreferences preferences;
  final AppUpdateService updates;
  final AppUpdateInstaller installer;
}

/// Makes the API/auth services available to every native screen without
/// global mutable state.
class AppScope extends InheritedWidget {
  const AppScope({super.key, required this.services, required super.child});

  final AppServices services;

  static AppServices of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppScope>();
    assert(scope != null, 'No AppScope found in widget tree.');
    return scope!.services;
  }

  @override
  bool updateShouldNotify(AppScope oldWidget) => oldWidget.services != services;
}
