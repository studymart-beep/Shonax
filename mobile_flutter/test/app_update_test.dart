import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:shonax_app/core/app_update.dart';

const _apkUrl = 'https://pub-362f0f6f27b74512b627d39d5a2ebb6a.r2.dev/SHONAX.apk';
const _sha = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

Map<String, dynamic> _manifestJson({
  String version = '1.0.2',
  int build = 3,
  String sha = _sha,
  String url = _apkUrl,
}) =>
    <String, dynamic>{
      'versionName': version,
      'buildNumber': build,
      'apkUrl': url,
      'sha256': sha,
      'releaseNotes': 'Bug fixes and improvements.',
    };

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('UpdateManifest.tryParse', () {
    test('parses a complete manifest', () {
      final parsed = UpdateManifest.tryParse(_manifestJson());
      expect(parsed, isNotNull);
      expect(parsed!.versionName, '1.0.2');
      expect(parsed.buildNumber, 3);
      expect(parsed.apkUrl.toString(), _apkUrl);
      expect(parsed.sha256, _sha);
      expect(parsed.releaseNotes, contains('Bug fixes'));
    });

    test('accepts common alias keys', () {
      final parsed = UpdateManifest.tryParse(<String, dynamic>{
        'version': '2.0.0',
        'versionCode': 10,
        'downloadUrl': _apkUrl,
        'checksum': _sha.toUpperCase(),
        'changelog': 'Notes',
      });
      expect(parsed, isNotNull);
      expect(parsed!.versionName, '2.0.0');
      expect(parsed.buildNumber, 10);
      expect(parsed.sha256, _sha);
    });

    test('rejects unsafe or incomplete manifests', () {
      expect(UpdateManifest.tryParse(null), isNull);
      expect(UpdateManifest.tryParse(<String, dynamic>{}), isNull);
      expect(
        UpdateManifest.tryParse(_manifestJson(sha: 'not-a-checksum')),
        isNull,
      );
      expect(
        UpdateManifest.tryParse(_manifestJson(sha: _sha.substring(0, 63))),
        isNull,
      );
      expect(
        UpdateManifest.tryParse(
          _manifestJson(url: 'http://pub-362f0f6f27b74512b627d39d5a2ebb6a.r2.dev/SHONAX.apk'),
        ),
        isNull,
      );
      expect(UpdateManifest.tryParse(_manifestJson(build: 0)), isNull);
    });
  });

  group('isNewerVersion', () {
    test('compares version tuples then build numbers', () {
      expect(isNewerVersion('1.0.2', 3, '1.0.1', 2), isTrue);
      expect(isNewerVersion('1.0.1', 3, '1.0.1', 2), isTrue);
      expect(isNewerVersion('1.0.1', 2, '1.0.1', 2), isFalse);
      expect(isNewerVersion('1.0.0', 9, '1.0.1', 2), isFalse);
      expect(isNewerVersion('1.1', 1, '1.0.9', 99), isTrue);
      expect(isNewerVersion('2.0.0', 1, '1.9.9', 99), isTrue);
    });
  });

  group('AppUpdateService.checkForUpdate', () {
    AppUpdateService serviceWith(http.Client client) => AppUpdateService(
          client: client,
          manifestUri: Uri.parse('https://example.test/manifest.json'),
          versionReader: () async => const InstalledVersion('1.0.1', 2),
        );

    test('returns the manifest only for a strictly newer release', () async {
      final service = serviceWith(
        MockClient(
          (_) async => http.Response(jsonEncode(_manifestJson()), 200),
        ),
      );
      final info = await service.checkForUpdate();
      expect(info, isNotNull);
      expect(info!.versionName, '1.0.2');
    });

    test('returns null for equal, older, missing or broken manifests',
        () async {
      final equal = serviceWith(
        MockClient(
          (_) async =>
              http.Response(jsonEncode(_manifestJson(version: '1.0.1', build: 2)), 200),
        ),
      );
      expect(await equal.checkForUpdate(), isNull);

      final older = serviceWith(
        MockClient(
          (_) async =>
              http.Response(jsonEncode(_manifestJson(version: '1.0.0', build: 1)), 200),
        ),
      );
      expect(await older.checkForUpdate(), isNull);

      final missing = serviceWith(MockClient((_) async => http.Response('', 404)));
      expect(await missing.checkForUpdate(), isNull);

      final malformed = serviceWith(
        MockClient((_) async => http.Response('not json', 200)),
      );
      expect(await malformed.checkForUpdate(), isNull);

      final offline = serviceWith(
        MockClient((_) async => throw http.ClientException('offline')),
      );
      expect(await offline.checkForUpdate(), isNull);

      final badChecksum = serviceWith(
        MockClient(
          (_) async => http.Response(
            jsonEncode(_manifestJson(sha: 'xyz')),
            200,
          ),
        ),
      );
      expect(await badChecksum.checkForUpdate(), isNull);
    });
  });

  group('published release transitions', () {
    AppUpdateService serviceFor(
      InstalledVersion installed,
      http.Client client,
    ) =>
        AppUpdateService(
          client: client,
          manifestUri: Uri.parse('https://example.test/manifest.json'),
          versionReader: () async => installed,
        );

    // The exact manifest currently published on the R2 distribution.
    const publishedManifest = '''
{
  "versionName": "1.0.3",
  "buildNumber": 4,
  "apkUrl": "https://pub-362f0f6f27b74512b627d39d5a2ebb6a.r2.dev/SHONAX.apk",
  "sha256": "8df706d0585f2d8541755d0a828e472c23f2ab09f3d29f3cfb906450d63a07a5",
  "releaseNotes": "SHONAX 1.0.3 is now available. This update adds in-app update notifications so you can update with one tap."
}
''';

    test('parser accepts the exact published manifest', () {
      final parsed = UpdateManifest.tryParse(jsonDecode(publishedManifest));
      expect(parsed, isNotNull);
      expect(parsed!.versionName, '1.0.3');
      expect(parsed.buildNumber, 4);
      expect(parsed.apkUrl.toString(), _apkUrl);
      expect(parsed.sha256, isA<String>());
      expect(parsed.sha256.length, 64);
    });

    test('installed 1.0.1+2 detects published 1.0.3+4', () async {
      final service = serviceFor(
        const InstalledVersion('1.0.1', 2),
        MockClient((_) async => http.Response(publishedManifest, 200)),
      );
      final info = await service.checkForUpdate();
      expect(info, isNotNull);
      expect(info!.versionName, '1.0.3');
      expect(info.buildNumber, 4);
    });

    test('installed 1.0.2+3 detects published 1.0.3+4', () async {
      final service = serviceFor(
        const InstalledVersion('1.0.2', 3),
        MockClient((_) async => http.Response(publishedManifest, 200)),
      );
      final info = await service.checkForUpdate();
      expect(info, isNotNull);
      expect(info!.versionName, '1.0.3');
    });

    test('installed 1.0.3+4 is current: no update', () async {
      final service = serviceFor(
        const InstalledVersion('1.0.3', 4),
        MockClient((_) async => http.Response(publishedManifest, 200)),
      );
      expect(await service.checkForUpdate(), isNull);
    });

    test('installed newer than remote: no update', () async {
      final service = serviceFor(
        const InstalledVersion('1.0.4', 5),
        MockClient((_) async => http.Response(publishedManifest, 200)),
      );
      expect(await service.checkForUpdate(), isNull);
    });

    test('offline check fails safely and logs a diagnostic category',
        () async {
      final logs = <String>[];
      final originalDebugPrint = debugPrint;
      debugPrint = (message, {wrapWidth}) {
        if (message != null) logs.add(message);
      };
      addTearDown(() => debugPrint = originalDebugPrint);

      final service = serviceFor(
        const InstalledVersion('1.0.1', 2),
        MockClient((_) async => throw http.ClientException('offline')),
      );
      expect(await service.checkForUpdate(), isNull);
      expect(
        logs.any((line) => line.contains('manifest fetch failed')),
        isTrue,
      );
      expect(logs.any((line) => line.contains('example.test')), isFalse);
    });
  });

  group('AppUpdateService.downloadApk', () {
    late Directory tempDir;

    setUp(() {
      tempDir = Directory.systemTemp.createTempSync('shonax_update_test');
    });

    tearDown(() {
      if (tempDir.existsSync()) tempDir.deleteSync(recursive: true);
    });

    AppUpdateService serviceWithBytes(List<int> bytes) {
      final client = MockClient.streaming(
        (request, bodyStream) async => http.StreamedResponse(
          Stream.fromIterable([
            bytes.sublist(0, bytes.length ~/ 2),
            bytes.sublist(bytes.length ~/ 2),
          ]),
          200,
          contentLength: bytes.length,
        ),
      );
      return AppUpdateService(
        client: client,
        manifestUri: Uri.parse('https://example.test/manifest.json'),
        versionReader: () async => const InstalledVersion('1.0.1', 2),
        directoryProvider: () async => tempDir,
      );
    }

    test('downloads, reports progress and verifies the checksum', () async {
      final bytes = utf8.encode('fake-shonax-apk-bytes-for-test');
      final digest = sha256.convert(bytes).toString();
      final service = serviceWithBytes(bytes);
      final manifest = UpdateManifest.tryParse(_manifestJson(sha: digest))!;
      final progress = <(int, int)>[];

      final file = await service.downloadApk(
        manifest,
        onProgress: (received, total) => progress.add((received, total)),
      );

      expect(await file.readAsBytes(), bytes);
      expect(progress, isNotEmpty);
      expect(progress.last, (bytes.length, bytes.length));
    });

    test('deletes and rejects a corrupted download', () async {
      final bytes = utf8.encode('tampered-bytes');
      final service = serviceWithBytes(bytes);
      final manifest = UpdateManifest.tryParse(_manifestJson())!;

      await expectLater(
        service.downloadApk(manifest),
        throwsA(isA<UpdateChecksumException>()),
      );
      expect(tempDir.listSync(), isEmpty);
    });

    test('cancels an interrupted download and cleans up', () async {
      final bytes = utf8.encode('partial-download-bytes');
      final service = serviceWithBytes(bytes);
      final manifest = UpdateManifest.tryParse(_manifestJson())!;
      var checks = 0;

      await expectLater(
        service.downloadApk(
          manifest,
          shouldCancel: () => ++checks > 1,
        ),
        throwsA(isA<UpdateCancelledException>()),
      );
      expect(tempDir.listSync(), isEmpty);
    });
  });

  testWidgets('platform version falls back to app config without a channel',
      (tester) async {
    const channel = MethodChannel('shonax/app_version');
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (call) async {
      throw PlatformException(code: 'unavailable');
    });
    addTearDown(() {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, null);
    });

    final service = AppUpdateService(
      client: MockClient(
        (_) async => http.Response(
          jsonEncode(_manifestJson(version: '999.0.0', build: 999)),
          200,
        ),
      ),
      manifestUri: Uri.parse('https://example.test/manifest.json'),
    );
    // Installed fallback is the shipped app version, manifest is far newer.
    expect(await service.checkForUpdate(), isNotNull);
  });

  testWidgets('update prompt shows version/notes and both actions',
      (tester) async {
    bool? result;
    final manifest = UpdateManifest.tryParse(_manifestJson())!;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (context) => ElevatedButton(
              onPressed: () async {
                result = await showAppUpdatePrompt(context, manifest);
              },
              child: const Text('trigger'),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('trigger'));
    await tester.pumpAndSettle();
    expect(find.text('A new SHONAX update is available!'), findsOneWidget);
    expect(find.textContaining('1.0.2'), findsOneWidget);
    expect(find.text('Bug fixes and improvements.'), findsOneWidget);
    expect(find.text('LATER'), findsOneWidget);
    expect(find.text('UPDATE NOW'), findsOneWidget);

    await tester.tap(find.text('LATER'));
    await tester.pumpAndSettle();
    expect(result, isFalse);
    expect(find.text('A new SHONAX update is available!'), findsNothing);

    await tester.tap(find.text('trigger'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('UPDATE NOW'));
    await tester.pumpAndSettle();
    expect(result, isTrue);
  });
}
