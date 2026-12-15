export type ErrorCode =
  | "bad_request"
  | "validation_error"
  | "unauthorized"
  | "forbidden"
  | "email_not_verified"
  | "mfa_required"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "cors_rejected"
  | "payload_too_large"
  | "service_unavailable"
  | "database_unavailable"
  | "payment_provider_unconfigured"
  | "payment_provider_error"
  | "invalid_webhook_signature"
  | "currency_unsupported"
  | "currency_locked"
  | "fx_quote_expired"
  | "fx_quote_invalid"
  | "fx_rate_stale"
  | "fx_unavailable"
  | "amount_below_minimum"
  | "internal_error"
  | "file_too_large"
  | "invalid_file_content"
  | "file_type_not_allowed"
  | "upload_expired"
  | "upload_rate_limited"
  | "storage_cleanup_failed"
  | "no_records"
  | "no_fields"
  | "export_failed";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }

  static badRequest(message: string, details?: unknown) {
    return new ApiError(400, "bad_request", message, details);
  }

  static validation(message: string, details?: unknown) {
    return new ApiError(400, "validation_error", message, details);
  }

  static unauthorized(message = "Authentication is required.") {
    return new ApiError(401, "unauthorized", message);
  }

  static forbidden(message = "You do not have access to this resource.") {
    return new ApiError(403, "forbidden", message);
  }

  static mfaRequired(
    message = "Two-factor authentication verification is required.",
  ) {
    return new ApiError(403, "mfa_required", message);
  }

  static notFound(message = "Resource not found.") {
    return new ApiError(404, "not_found", message);
  }

  static conflict(message: string, details?: unknown) {
    return new ApiError(409, "conflict", message, details);
  }

  static unavailable(message: string, details?: unknown) {
    return new ApiError(503, "service_unavailable", message, details);
  }

  static databaseUnavailable(message = "The database is not available.") {
    return new ApiError(503, "database_unavailable", message);
  }

  static providerUnconfigured(message = "No payment provider is configured.") {
    return new ApiError(503, "payment_provider_unconfigured", message);
  }
}
