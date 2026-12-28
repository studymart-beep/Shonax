import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart' show debugPrint, kDebugMode;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';

import '../app_config.dart';
import '../theme.dart';

/// Debug-only diagnostics for the update flow. Logs categories, HTTP
/// statuses and public version/checksum values only — never credentials,
/// authorization headers, full URLs, or user data.
void _logUpdate(String message) {
  if (kDebugMode) {
    debugPrint('[SHONAX_UPDATE] $message');
  }
}

/// The installed app's version as reported by Android, with a compile-time
/// fallback for environments without the platform channel (tests/web).
class InstalledVersion {
  const InstalledVersion(this.versionName, this.buildNumber);

  final String versionName;
  final int buildNumber;
}

typedef VersionReader = Future<InstalledVersion> Function();

Future<InstalledVersion> _platformVersion() async {
  try {
    final result = await const MethodChannel('shonax/app_version')
        .invokeMapMethod<String, dynamic>('getVersion');
    final name = result?['versionName']?.toString() ?? '';
    final rawBuild = result?['buildNumber'];
    final build = rawBuild is int
        ? rawBuild
        : int.tryParse('${rawBuild ?? ''}') ?? 0;
    if (name.isNotEmpty) return InstalledVersion(name, build);
  } on Object {
    _logUpdate('installed version channel unavailable; using config fallback');
    // Fall through to the compile-time configuration below.
  }
  return InstalledVersion(
    AppConfig.appVersion,
    int.tryParse(AppConfig.appBuild) ?? 0,
  );
}

/// A release entry from the published update manifest that sits next to the
/// APK on the existing Cloudflare R2 distribution:
/// `…/manifest.json` with `versionName`, `buildNumber`, `apkUrl`, `sha256`
/// and optional `releaseNotes` (common alias keys are also accepted).
class UpdateManifest {
  const UpdateManifest({
    required this.versionName,
    required this.buildNumber,
    required this.apkUrl,
    required this.sha256,
    this.releaseNotes = '',
  });

  final String versionName;
  final int buildNumber;
  final Uri apkUrl;
  final String sha256;
  final String releaseNotes;

  static final _sha256Pattern = RegExp(r'^[0-9a-fA-F]{64}$');

  static String? _stringValue(Map<dynamic, dynamic> map, List<String> keys) {
    for (final key in keys) {
      final value = map[key];
      if (value != null && '$value'.trim().isNotEmpty) return '$value'.trim();
    }
    return null;
  }

  static int? _intValue(Map<dynamic, dynamic> map, List<String> keys) {
    for (final key in keys) {
      final value = map[key];
      if (value is int) return value;
      if (value is num) return value.toInt();
      final parsed = int.tryParse('${value ?? ''}'.trim());
      if (parsed != null) return parsed;
    }
    return null;
  }

  /// Parses a manifest payload, returning null for anything incomplete or
  /// unsafe (missing fields, non-HTTPS APK URL, malformed checksum). An
  /// unusable manifest must never prompt for an update.
  static UpdateManifest? tryParse(Object? json) {
    if (json is! Map) return null;
    var map = json;
    final nested = json['release'];
    if (nested is Map) {
      map = <dynamic, dynamic>{...map, ...nested};
    }

    final versionName = _stringValue(map, const [
      'versionName',
      'version',
      'latestVersion',
      'appVersion',
    ]);
    final buildNumber = _intValue(map, const [
      'buildNumber',
      'build',
      'versionCode',
      'code',
      'build_number',
    ]);
    final apkUrlText = _stringValue(map, const [
      'apkUrl',
      'downloadUrl',
      'url',
      'apk',
    ]);
    final sha256 = _stringValue(map, const [
      'sha256',
      'checksum',
      'sha256Checksum',
      'hash',
    ]);
    final notes = _stringValue(map, const [
      'releaseNotes',
      'notes',
      'changelog',
      'description',
    ]);

    if (versionName == null || buildNumber == null || buildNumber <= 0) {
      return null;
    }
    final apkUrl = apkUrlText == null ? null : Uri.tryParse(apkUrlText);
    if (apkUrl == null || apkUrl.scheme != 'https' || apkUrl.host.isEmpty) {
      return null;
    }
    if (sha256 == null || !_sha256Pattern.hasMatch(sha256)) return null;

    return UpdateManifest(
      versionName: versionName,
      buildNumber: buildNumber,
      apkUrl: apkUrl,
      sha256: sha256.toLowerCase(),
      releaseNotes: notes ?? '',
    );
  }
}

/// True when [remote] is newer than [local]: dotted numeric version tuples
/// are compared first, then the build number breaks ties.
bool isNewerVersion(
  String remoteName,
  int remoteBuild,
  String localName,
  int localBuild,
) {
  final remote = _versionParts(remoteName);
  final local = _versionParts(localName);
  final length = remote.length > local.length ? remote.length : local.length;
  for (var i = 0; i < length; i++) {
    final remotePart = i < remote.length ? remote[i] : 0;
    final localPart = i < local.length ? local[i] : 0;
    if (remotePart != localPart) return remotePart > localPart;
  }
  return remoteBuild > localBuild;
}

List<int> _versionParts(String version) {
  return version.split('.').map((part) {
    final match = RegExp(r'^\d+').firstMatch(part.trim());
    return match == null ? 0 : int.tryParse(match.group(0)!) ?? 0;
  }).toList();
}

class UpdateDownloadException implements Exception {
  const UpdateDownloadException(this.message);

  final String message;

  @override
  String toString() => message;
}

class UpdateChecksumException extends UpdateDownloadException {
  const UpdateChecksumException()
      : super(
          'The downloaded update was corrupted (checksum mismatch). '
          'Please try again.',
        );
}

class UpdateCancelledException extends UpdateDownloadException {
  const UpdateCancelledException() : super('Download cancelled.');
}

/// Checks the published manifest, downloads the APK with progress, and
/// verifies its SHA-256 before anything reaches the installer. Every
/// failure mode (offline, 404, malformed manifest) resolves to "no update"
/// or a typed exception — never a fake prompt or a silent install.
class AppUpdateService {
  AppUpdateService({
    http.Client? client,
    VersionReader? versionReader,
    Future<Directory> Function()? directoryProvider,
    Uri? manifestUri,
  })  : _client = client ?? http.Client(),
        _version = versionReader ?? _platformVersion,
        _directory = directoryProvider ?? _defaultUpdateDirectory,
        _manifestUri = manifestUri ?? Uri.parse(AppConfig.updateManifestUrl);

  final http.Client _client;
  final VersionReader _version;
  final Future<Directory> Function() _directory;
  final Uri _manifestUri;

  static Future<Directory> _defaultUpdateDirectory() async {
    final base =
        await getExternalStorageDirectory() ?? await getTemporaryDirectory();
    final directory = Directory('${base.path}/updates');
    await directory.create(recursive: true);
    return directory;
  }

  /// Returns the manifest only when it describes a strictly newer release.
  /// Failures are logged (debug only, categories/statuses/versions) before
  /// resolving to "no update" so a missing prompt is diagnosable.
  Future<UpdateManifest?> checkForUpdate() async {
    http.Response response;
    try {
      response = await _client
          .get(_manifestUri)
          .timeout(const Duration(seconds: 10));
    } on Object catch (error) {
      _logUpdate('manifest fetch failed (${error.runtimeType})');
      return null;
    }
    _logUpdate('manifest fetch status=${response.statusCode}');
    if (response.statusCode != 200) return null;

    UpdateManifest? manifest;
    try {
      final body =
          utf8.decode(response.bodyBytes).replaceFirst('\uFEFF', '');
      manifest = UpdateManifest.tryParse(jsonDecode(body));
    } on Object catch (error) {
      _logUpdate('manifest parse failed (${error.runtimeType})');
      return null;
    }
    if (manifest == null) {
      _logUpdate('manifest parse failed (incomplete or invalid fields)');
      return null;
    }

    final current = await _version();
    final newer = isNewerVersion(
      manifest.versionName,
      manifest.buildNumber,
      current.versionName,
      current.buildNumber,
    );
    _logUpdate(
      'installed=${current.versionName}+${current.buildNumber} '
      'remote=${manifest.versionName}+${manifest.buildNumber} '
      'update_available=$newer',
    );
    return newer ? manifest : null;
  }

  /// Downloads the APK to app-specific storage, reports progress, and
  /// verifies the published SHA-256. Partial/corrupt files are deleted.
  Future<File> downloadApk(
    UpdateManifest manifest, {
    void Function(int received, int total)? onProgress,
    bool Function()? shouldCancel,
  }) async {
    final directory = await _directory();
    final file = File('${directory.path}/shonax-update-${manifest.buildNumber}.apk');
    if (await file.exists()) await file.delete();

    http.StreamedResponse response;
    try {
      response = await _client.send(http.Request('GET', manifest.apkUrl));
    } on Object catch (error) {
      _logUpdate('apk download request failed (${error.runtimeType})');
      throw const UpdateDownloadException(
        'Could not download the update. Check your connection and try again.',
      );
    }
    _logUpdate('apk download status=${response.statusCode}');
    if (response.statusCode != 200) {
      throw UpdateDownloadException(
        'Download failed (HTTP ${response.statusCode}). Please try again.',
      );
    }

    final total = response.contentLength ?? -1;
    final sink = file.openWrite();
    var received = 0;
    try {
      await for (final chunk in response.stream) {
        if (shouldCancel?.call() == true) {
          await sink.close();
          if (await file.exists()) await file.delete();
          throw const UpdateCancelledException();
        }
        sink.add(chunk);
        received += chunk.length;
        onProgress?.call(received, total);
      }
      await sink.flush();
      await sink.close();
    } on UpdateCancelledException {
      _logUpdate('apk download cancelled by user');
      rethrow;
    } on Object catch (error) {
      _logUpdate('apk download interrupted (${error.runtimeType})');
      try {
        await sink.close();
      } on Object {
        // Already closing/closed.
      }
      if (await file.exists()) await file.delete();
      throw const UpdateDownloadException(
        'Download was interrupted. Please try again.',
      );
    }

    final digest = await sha256.bind(file.openRead()).first;
    final actualSha256 = digest.toString().toLowerCase();
    _logUpdate('apk download complete bytes=$received');
    if (actualSha256 != manifest.sha256.toLowerCase()) {
      _logUpdate(
        'sha256 verification failed expected=${manifest.sha256} actual=$actualSha256',
      );
      if (await file.exists()) await file.delete();
      throw const UpdateChecksumException();
    }
    _logUpdate('sha256 verification passed');
    return file;
  }
}

/// Launches the Android package installer for a verified APK. Android always
/// shows its own approval dialog — there is no silent install path.
class AppUpdateInstaller {
  const AppUpdateInstaller();

  static const MethodChannel _channel = MethodChannel('shonax/app_installer');

  /// Returns `launched` when the system installer was opened, or
  /// `permission_required` when the user must first allow installs from
  /// this app in Android settings.
  Future<String> install(File apk) async {
    try {
      final result = await _channel.invokeMethod<String>('installApk', {
            'path': apk.path,
          }) ??
          'error';
      _logUpdate('installer result=$result');
      return result;
    } on PlatformException catch (error) {
      _logUpdate('installer launch failed code=${error.code}');
      throw UpdateDownloadException(
        error.message ?? 'Could not open the installer.',
      );
    }
  }

  Future<void> openInstallSettings() async {
    try {
      await _channel.invokeMethod<void>('openInstallSettings');
    } on Object {
      // Nothing else can be done from here; the update can be retried.
    }
  }
}

/// Shows the update-available prompt. Resolves true only when the user
/// taps UPDATE NOW.
Future<bool> showAppUpdatePrompt(
  BuildContext context,
  UpdateManifest info,
) async {
  final result = await showDialog<bool>(
    context: context,
    barrierDismissible: false,
    builder: (dialogContext) => AlertDialog(
      icon: Container(
        padding: const EdgeInsets.all(12),
        decoration: const BoxDecoration(
          color: ShonaxColors.emeraldSoft,
          shape: BoxShape.circle,
        ),
        child: const Icon(
          Icons.system_update_rounded,
          color: ShonaxColors.emerald,
          size: 28,
        ),
      ),
      title: const Text('A new SHONAX update is available!'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Version ${info.versionName} (build ${info.buildNumber})',
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
          if (info.releaseNotes.isNotEmpty) ...[
            const SizedBox(height: 10),
            Flexible(
              child: SingleChildScrollView(
                child: Text(info.releaseNotes),
              ),
            ),
          ],
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(dialogContext).pop(false),
          child: const Text('LATER'),
        ),
        FilledButton(
          onPressed: () => Navigator.of(dialogContext).pop(true),
          child: const Text('UPDATE NOW'),
        ),
      ],
    ),
  );
  return result ?? false;
}

/// Runs the download → checksum → installer flow with progress and
/// recoverable error states (offline, interrupted, corrupted, cancelled,
/// permission-required).
Future<void> runAppUpdateFlow(
  BuildContext context,
  AppUpdateService service,
  AppUpdateInstaller installer,
  UpdateManifest info,
) {
  return showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (_) => _UpdateFlowDialog(
      service: service,
      installer: installer,
      info: info,
    ),
  );
}

class _UpdateFlowDialog extends StatefulWidget {
  const _UpdateFlowDialog({
    required this.service,
    required this.installer,
    required this.info,
  });

  final AppUpdateService service;
  final AppUpdateInstaller installer;
  final UpdateManifest info;

  @override
  State<_UpdateFlowDialog> createState() => _UpdateFlowDialogState();
}

class _UpdateFlowDialogState extends State<_UpdateFlowDialog> {
  double? _progress;
  int _receivedBytes = 0;
  bool _cancelRequested = false;
  bool _installLaunched = false;
  bool _permissionRequired = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _start();
  }

  Future<void> _start() async {
    setState(() {
      _progress = null;
      _receivedBytes = 0;
      _cancelRequested = false;
      _installLaunched = false;
      _permissionRequired = false;
      _error = null;
    });
    try {
      final file = await widget.service.downloadApk(
        widget.info,
        shouldCancel: () => _cancelRequested,
        onProgress: (received, total) {
          if (!mounted) return;
          setState(() {
            _receivedBytes = received;
            _progress = total > 0 ? received / total : null;
          });
        },
      );
      if (!mounted) return;
      final result = await widget.installer.install(file);
      if (!mounted) return;
      setState(() {
        if (result == 'permission_required') {
          _permissionRequired = true;
        } else {
          _installLaunched = true;
        }
      });
    } on UpdateCancelledException {
      if (mounted) Navigator.of(context).pop();
    } on UpdateChecksumException {
      if (mounted) {
        setState(() => _error = const UpdateChecksumException().message);
      }
    } on UpdateDownloadException catch (error) {
      if (mounted) setState(() => _error = error.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final Widget content;
    final List<Widget> actions;
    if (_error != null) {
      content = Text(_error!);
      actions = [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('LATER'),
        ),
        FilledButton(
          onPressed: _start,
          child: const Text('TRY AGAIN'),
        ),
      ];
    } else if (_permissionRequired) {
      content = const Text(
        'SHONAX needs your permission to install updates. '
        'Allow installs for SHONAX in Android settings, then tap Update Now again.',
      );
      actions = [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('LATER'),
        ),
        FilledButton(
          onPressed: () async {
            final navigator = Navigator.of(context);
            await widget.installer.openInstallSettings();
            if (mounted) navigator.pop();
          },
          child: const Text('OPEN SETTINGS'),
        ),
      ];
    } else if (_installLaunched) {
      content = const Text(
        'The installer has opened. Approve the installation to finish '
        'updating — your SHONAX account and data stay intact.',
      );
      actions = [
        FilledButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('DONE'),
        ),
      ];
    } else {
      final megabytes = (_receivedBytes / (1024 * 1024)).toStringAsFixed(1);
      content = Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          LinearProgressIndicator(value: _progress),
          const SizedBox(height: 10),
          Text(
            _progress == null
                ? 'Downloading… $megabytes MB'
                : 'Downloading… ${(_progress! * 100).toStringAsFixed(0)}% ($megabytes MB)',
          ),
        ],
      );
      actions = [
        TextButton(
          onPressed: () => setState(() => _cancelRequested = true),
          child: const Text('CANCEL'),
        ),
      ];
    }

    return PopScope(
      canPop: _error != null || _installLaunched || _permissionRequired,
      child: AlertDialog(
        title: const Text('Updating SHONAX'),
        content: content,
        actions: actions,
      ),
    );
  }
}
