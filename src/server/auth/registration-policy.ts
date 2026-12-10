import type { Role } from "./roles";

/**
 * The only role a public sign-up may ever receive.
 *
 * Administrator accounts are provisioned separately by a trusted, server-side
 * process. The registration flow must call resolvePublicSignupRole() instead of
 * accepting a role from the request body or form data.
 */
export const PUBLIC_SIGNUP_ROLE: Role = "user";

/**
 * Resolve the role assigned by public registration.
 *
 * This function deliberately takes no arguments. There is no supported way for
 * a public request to request an administrator account.
 */
export function resolvePublicSignupRole(): Role {
  return PUBLIC_SIGNUP_ROLE;
}
