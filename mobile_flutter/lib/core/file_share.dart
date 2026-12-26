library shonax_app.core;

import 'dart:io';

import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import 'api_client.dart';

/// Writes a backend-generated document to the app's temporary directory and
/// hands it to the platform share sheet. Nothing is stored permanently and no
/// financial data is copied into app preferences.
Future<void> shareDownloadedFile(
  DownloadedFile file, {
  String? subject,
}) async {
  final directory = await getTemporaryDirectory();
  final requestedName = file.fileName.trim().isEmpty
      ? 'shonax-download'
      : file.fileName.trim();
  final safeName = requestedName
      .split(RegExp(r'[\\/]'))
      .last
      .replaceAll(RegExp(r'[^A-Za-z0-9._-]+'), '_');
  final fileName = safeName.isEmpty ? 'shonax-download' : safeName;
  final path =
      '${directory.path}/${DateTime.now().microsecondsSinceEpoch}_$fileName';
  final output = File(path);
  try {
    await output.writeAsBytes(file.bytes, flush: true);
    await SharePlus.instance.share(
      ShareParams(
        subject: subject ?? fileName,
        files: [XFile(path, mimeType: file.contentType)],
      ),
    );
  } finally {
    try {
      if (await output.exists()) {
        await output.delete();
      }
    } catch (_) {
      // Best-effort cleanup only; do not leak file contents or paths.
    }
  }
}
