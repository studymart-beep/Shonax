library shonax_app.core;

import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:uuid/uuid.dart';

import '../app_config.dart';
import '../models/models.dart';

class ApiException implements Exception {
  const ApiException({
    required this.message,
    this.code = 'request_failed',
    this.status,
    this.retryable = false,
  });

  final String message;
  final String code;
  final int? status;
  final bool retryable;

  @override
  String toString() => message;
}

class ApiResponse<T> {
  const ApiResponse(this.data, {this.page});

  final T data;
  final PageInfo? page;
}

class DownloadedFile {
  const DownloadedFile({
    required this.bytes,
    required this.fileName,
    required this.contentType,
  });

  final List<int> bytes;
  final String fileName;
  final String contentType;
}

/// Single HTTP boundary for the Express API. The backend remains the authority
/// for all amounts and statuses; this layer only transports JSON and files.
class ApiClient {
  ApiClient({
    http.Client? httpClient,
    SupabaseClient? supabase,
    this.onUnauthorized,
  })  : _http = httpClient ?? http.Client(),
        _supabase = supabase;

  final http.Client _http;
  final SupabaseClient? _supabase;
  final Future<void> Function()? onUnauthorized;

  final _uuid = const Uuid();

  Map<String, String> _headers({required bool anonymous, bool hasBody = false}) {
    final headers = <String, String>{
      'Accept': 'application/json',
      'X-SHONAX-Client': 'flutter/${AppConfig.authScheme}',
    };
    if (hasBody) headers['Content-Type'] = 'application/json';
    if (!anonymous) {
      final token = _supabase?.auth.currentSession?.accessToken;
      if (token != null && token.isNotEmpty) {
        headers['Authorization'] = 'Bearer $token';
      }
    }
    return headers;
  }

  Uri _uri(String path, [Map<String, Object?>? query]) {
    final base = AppConfig.apiBaseUrl.replaceAll(RegExp(r'/$'), '');
    final suffix = path.startsWith('/') ? path : '/$path';
    final cleanQuery = <String, String>{};
    query?.forEach((key, value) {
      if (value != null && value.toString().isNotEmpty) {
        cleanQuery[key] = value.toString();
      }
    });
    return Uri.parse('$base$suffix').replace(queryParameters: cleanQuery.isEmpty ? null : cleanQuery);
  }

  Future<ApiResponse<Object?>> _request(
    String method,
    String path, {
    Map<String, Object?>? query,
    Object? body,
    bool anonymous = false,
    Map<String, String>? extraHeaders,
  }) async {
    late final http.Response response;
    try {
      final headers = _headers(anonymous: anonymous, hasBody: body != null);
      if (extraHeaders != null) headers.addAll(extraHeaders);
      final uri = _uri(path, query);
      final encoded = body == null ? null : jsonEncode(body);
      response = switch (method) {
        'GET' => await _http.get(uri, headers: headers).timeout(_timeout),
        'POST' => await _http.post(uri, headers: headers, body: encoded).timeout(_timeout),
        'PATCH' => await _http.patch(uri, headers: headers, body: encoded).timeout(_timeout),
        'DELETE' => await _http.delete(uri, headers: headers).timeout(_timeout),
        _ => throw ApiException(message: 'Unsupported HTTP method.'),
      };
    } on TimeoutException {
      throw const ApiException(
        message: 'The request timed out. Check your connection and try again.',
        code: 'network_timeout',
        retryable: true,
      );
    } on ApiException {
      rethrow;
    } catch (_) {
      throw const ApiException(
        message: 'Could not reach SHONAX. Check your connection and try again.',
        code: 'network_error',
        retryable: true,
      );
    }

    if (response.statusCode == 401 && !anonymous) {
      await onUnauthorized?.call();
      throw const ApiException(
        message: 'Your session has expired. Please log in again.',
        code: 'session_expired',
        status: 401,
      );
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      _throwServerError(response);
    }

    final decoded = _decodeJson(response.body);
    final data = decoded['data'];
    final meta = asMap(decoded['meta']);
    return ApiResponse<Object?>(
      data,
      page: meta['pagination'] == null
          ? null
          : PageInfo.fromJson(asMap(meta['pagination'])),
    );
  }

  static Duration get _timeout =>
      Duration(seconds: AppConfig.requestTimeoutSeconds);

  Map<String, dynamic> _decodeJson(String body) {
    if (body.trim().isEmpty) return <String, dynamic>{};
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map) return Map<String, dynamic>.from(decoded);
    } on FormatException {
      // Some public endpoints return plain files; callers use download methods.
    }
    throw const ApiException(
      message: 'The server returned an unexpected response.',
      code: 'invalid_response',
    );
  }

  Never _throwServerError(http.Response response) {
    String message = 'The request could not be completed.';
    String code = 'request_failed';
    try {
      final decoded = jsonDecode(response.body);
      if (decoded is Map) {
        final error = asMap(decoded['error']);
        message = str(error, 'message', message);
        code = str(error, 'code', code);
      }
    } on FormatException {
      if (response.statusCode >= 500) {
        message = 'SHONAX is temporarily unavailable. Please try again.';
      }
    }
    throw ApiException(
      message: message,
      code: code,
      status: response.statusCode,
      retryable: response.statusCode >= 500 || response.statusCode == 429,
    );
  }

  Future<Map<String, dynamic>> getMap(
    String path, {
    Map<String, Object?>? query,
    bool anonymous = false,
  }) async {
    final response = await _request('GET', path, query: query, anonymous: anonymous);
    return asMap(response.data);
  }

  Future<List<Map<String, dynamic>>> getList(
    String path, {
    Map<String, Object?>? query,
    bool anonymous = false,
  }) async {
    final response = await _request('GET', path, query: query, anonymous: anonymous);
    if (response.data is List) {
      return asMapList(response.data);
    }
    return <Map<String, dynamic>>[];
  }

  Future<ApiResponse<Map<String, dynamic>>> getMapWithPage(
    String path, {
    Map<String, Object?>? query,
  }) async {
    final response = await _request('GET', path, query: query);
    return ApiResponse<Map<String, dynamic>>(
      asMap(response.data),
      page: response.page,
    );
  }

  Future<ApiResponse<List<Map<String, dynamic>>>> getListWithPage(
    String path, {
    Map<String, Object?>? query,
  }) async {
    final response = await _request('GET', path, query: query);
    return ApiResponse<List<Map<String, dynamic>>>(
      response.data is List ? asMapList(response.data) : <Map<String, dynamic>>[],
      page: response.page,
    );
  }

  Future<Map<String, dynamic>> postMap(
    String path, {
    Object? body,
    bool anonymous = false,
    bool idempotent = false,
    String? idempotencyKey,
  }) async {
    final extra = idempotent
        ? <String, String>{
            'Idempotency-Key': idempotencyKey ?? _uuid.v4(),
          }
        : null;
    final response = await _request(
      'POST',
      path,
      body: body,
      anonymous: anonymous,
      extraHeaders: extra,
    );
    return asMap(response.data);
  }

  Future<Map<String, dynamic>> patchMap(String path, {Object? body}) async {
    final response = await _request('PATCH', path, body: body);
    return asMap(response.data);
  }

  Future<Map<String, dynamic>> deleteMap(String path) async {
    final response = await _request('DELETE', path);
    return asMap(response.data);
  }

  Future<DownloadedFile> download(
    String path, {
    Object? body,
    Map<String, Object?>? query,
    String method = 'GET',
  }) async {
    try {
      final headers = _headers(anonymous: false, hasBody: body != null);
      headers['Accept'] =
          'application/pdf, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, text/csv, application/octet-stream';
      final uri = _uri(path, query);
      final encoded = body == null ? null : jsonEncode(body);
      final response = switch (method) {
        'POST' => await _http.post(uri, headers: headers, body: encoded).timeout(_timeout),
        _ => await _http.get(uri, headers: headers).timeout(_timeout),
      };
      if (response.statusCode == 401) {
        await onUnauthorized?.call();
        throw const ApiException(
          message: 'Your session has expired. Please log in again.',
          code: 'session_expired',
          status: 401,
        );
      }
      if (response.statusCode < 200 || response.statusCode >= 300) {
        _throwServerError(response);
      }
      final disposition = response.headers['content-disposition'] ?? '';
      final match = RegExp(r'filename="?([^";]+)"?', caseSensitive: false)
          .firstMatch(disposition);
      return DownloadedFile(
        bytes: response.bodyBytes,
        fileName: match?.group(1)?.trim() ?? _fallbackFileName(path, method),
        contentType: response.headers['content-type'] ?? 'application/octet-stream',
      );
    } on ApiException {
      rethrow;
    } on TimeoutException {
      throw const ApiException(
        message: 'The download timed out. Please try again.',
        code: 'network_timeout',
        retryable: true,
      );
    } catch (_) {
      throw const ApiException(
        message: 'Could not download the file. Check your connection.',
        code: 'network_error',
        retryable: true,
      );
    }
  }

  String _fallbackFileName(String path, String method) {
    if (path.contains('export.csv')) return 'shonax-transactions.csv';
    if (path.contains('/export')) {
      return 'shonax-report.${method == 'POST' ? 'pdf' : 'csv'}';
    }
    if (path.contains('receipt.pdf')) return 'shonax-receipt.pdf';
    return 'shonax-download';
  }

  void dispose() => _http.close();
}
