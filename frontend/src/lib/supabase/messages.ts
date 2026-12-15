import type { AuthError } from "@supabase/supabase-js";

/**
 * Convert Supabase auth errors into safe, user-facing copy.
 * Avoids exposing provider internals while still distinguishing common states.
 */
export function getAuthErrorMessage(error: AuthError | null): string {
  if (!error) return "Something went wrong. Please try again.";

  const message = error.message.toLowerCase();
  const code = (error.code ?? "").toLowerCase();

  if (code.includes("email_not_confirmed") || message.includes("email not confirmed")) {
    return "Your email address is not verified yet. Check your inbox for the verification link, then sign in again.";
  }

  if (code.includes("invalid_credentials") || message.includes("invalid login credentials")) {
    return "The email address or password is incorrect. Please check your details and try again.";
  }

  if (code.includes("user_already_exists") || message.includes("already registered")) {
    return "An account with this email address already exists. Try signing in instead.";
  }

  if (code.includes("weak_password") || message.includes("password")) {
    return "Please choose a stronger password with at least 8 characters.";
  }

  if (code.includes("rate_limit") || message.includes("rate limit")) {
    return "Too many attempts right now. Please wait a few minutes and try again.";
  }

  if (code.includes("same_password")) {
    return "Your new password must be different from your current password.";
  }

  if (code.includes("session") || message.includes("session")) {
    return "Your session has expired. Please request a new link and try again.";
  }

  return "We could not complete that request. Please check your details and try again.";
}
