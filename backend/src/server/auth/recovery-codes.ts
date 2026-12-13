import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/**
 * Human-transcribable alphabet with no ambiguous characters (0/O, 1/I/L).
 * 32 symbols divides 256 exactly, so byte-derived indices are unbiased.
 */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 10;
const HASH_PREFIX = "scrypt";

export function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]/g, "");
}

/** Generate single-use recovery codes, formatted as XXXXX-XXXXX. */
export function generateRecoveryCodes(count: number): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    const bytes = randomBytes(CODE_LENGTH);
    let value = "";
    for (const byte of bytes) {
      value += CODE_ALPHABET[byte % CODE_ALPHABET.length];
    }
    codes.add(`${value.slice(0, 5)}-${value.slice(5)}`);
  }
  return [...codes];
}

/** Store only a salted scrypt hash. The plaintext code is never persisted. */
export function hashRecoveryCode(code: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(normalizeRecoveryCode(code), salt, 32);
  return `${HASH_PREFIX}$${salt}$${derived.toString("hex")}`;
}

export function verifyRecoveryCode(code: string, storedHash: string): boolean {
  const [scheme, salt, hash] = storedHash.split("$");
  if (scheme !== HASH_PREFIX || !salt || !hash) return false;

  const expected = Buffer.from(hash, "hex");
  if (expected.length === 0) return false;

  const derived = scryptSync(normalizeRecoveryCode(code), salt, expected.length);
  return timingSafeEqual(derived, expected);
}
