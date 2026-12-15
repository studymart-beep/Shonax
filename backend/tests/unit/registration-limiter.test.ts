import test from "node:test";
import assert from "node:assert/strict";
import { RegistrationLimiter } from "../../src/server/registration/registration-limiter.js";

const START = Date.UTC(2026, 0, 1, 12, 0, 0);
const WINDOW = 60_000;
const IP = "203.0.113.10";

function createLimiter(
  options: Partial<{
    emailLimit: number;
    emailWindowMs: number;
    ipLimit: number;
    ipWindowMs: number;
  }> = {},
): RegistrationLimiter {
  return new RegistrationLimiter({
    emailLimit: 3,
    emailWindowMs: WINDOW,
    ipLimit: 6,
    ipWindowMs: WINDOW,
    ...options,
  });
}

function attempt(
  limiter: RegistrationLimiter,
  email: string,
  now: number,
  ip: string | null = IP,
) {
  return limiter.check(email, ip, now);
}

test("repeated attempts for one email are restricted with a cooldown", () => {
  const limiter = createLimiter();

  assert.equal(attempt(limiter, "a@example.com", START).allowed, true);
  assert.equal(attempt(limiter, "a@example.com", START + 1_000).allowed, true);
  assert.equal(attempt(limiter, "a@example.com", START + 2_000).allowed, true);

  const blocked = attempt(limiter, "a@example.com", START + 3_000);
  assert.equal(blocked.allowed, false);
  if (!blocked.allowed) {
    assert.ok(blocked.retryAfterSeconds > 0);
    assert.ok(blocked.retryAfterSeconds <= WINDOW / 1000);
  }
});

test("another user can register while the first email is restricted", () => {
  const limiter = createLimiter();

  for (let index = 0; index < 3; index += 1) {
    attempt(limiter, "a@example.com", START + index);
  }
  assert.equal(attempt(limiter, "a@example.com", START + 10).allowed, false);

  // User B, same shared IP, is unaffected.
  const friend = attempt(limiter, "friend@example.com", START + 11);
  assert.equal(friend.allowed, true);
});

test("two legitimate users on the same Wi-Fi register independently", () => {
  const limiter = createLimiter();

  assert.equal(attempt(limiter, "one@example.com", START, IP).allowed, true);
  assert.equal(attempt(limiter, "two@example.com", START + 1, IP).allowed, true);
  assert.equal(attempt(limiter, "three@example.com", START + 2, IP).allowed, true);
});

test("the offending email stays restricted during its cooldown", () => {
  const limiter = createLimiter();

  for (let index = 0; index < 3; index += 1) {
    attempt(limiter, "a@example.com", START + index);
  }

  const during = attempt(limiter, "a@example.com", START + 30_000);
  assert.equal(during.allowed, false);
});

test("the email can register again after the cooldown expires", () => {
  const limiter = createLimiter();

  for (let index = 0; index < 3; index += 1) {
    attempt(limiter, "a@example.com", START + index);
  }

  const after = attempt(limiter, "a@example.com", START + WINDOW + 1);
  assert.equal(after.allowed, true);
});

test("blocked attempts do not consume the shared IP budget", () => {
  const limiter = createLimiter({ emailLimit: 2, ipLimit: 3 });

  // The blocked user retries many times; none of those retries may push the
  // shared network over its own limit.
  for (let index = 0; index < 10; index += 1) {
    attempt(limiter, "offender@example.com", START + index);
  }

  const other = attempt(limiter, "other@example.com", START + 20);
  assert.equal(other.allowed, true);
});

test("automated sign-ups across many emails hit the IP abuse guard", () => {
  const limiter = createLimiter({ ipLimit: 3 });

  assert.equal(attempt(limiter, "bot1@example.com", START).allowed, true);
  assert.equal(attempt(limiter, "bot2@example.com", START + 1).allowed, true);
  assert.equal(attempt(limiter, "bot3@example.com", START + 2).allowed, true);

  const blocked = attempt(limiter, "bot4@example.com", START + 3);
  assert.equal(blocked.allowed, false);
});

test("email matching is case and whitespace insensitive", () => {
  const limiter = createLimiter({ emailLimit: 2 });

  assert.equal(attempt(limiter, "User@Example.com", START).allowed, true);
  assert.equal(attempt(limiter, " user@example.COM ", START + 1).allowed, true);
  assert.equal(attempt(limiter, "USER@EXAMPLE.COM", START + 2).allowed, false);
});
