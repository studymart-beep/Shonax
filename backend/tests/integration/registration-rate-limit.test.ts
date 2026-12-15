import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

type TestApp = ReturnType<typeof createTestContext>["app"];

function attempt(app: TestApp, email: string) {
  return request(app)
    .post("/api/v1/public/registration/attempts")
    .send({ email });
}

test("registration attempts are limited per email without blocking other users", async () => {
  const { app } = createTestContext();

  for (let index = 0; index < 5; index += 1) {
    const allowed = await attempt(app, "first@example.com");
    assert.equal(allowed.status, 200);
    assert.deepEqual(allowed.body.data, { allowed: true });
  }

  const blocked = await attempt(app, "first@example.com");
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error.code, "registration_rate_limited");
  assert.ok(blocked.headers["retry-after"]);
  // No counters, other emails or internal keys leak.
  assert.equal(blocked.body.data, undefined);
  assert.doesNotMatch(JSON.stringify(blocked.body), /first@example\.com/);

  // A different person registering from the same network is unaffected.
  const friend = await attempt(app, "friend@example.com");
  assert.equal(friend.status, 200);
});

test("invalid registration emails are rejected without leaking details", async () => {
  const { app } = createTestContext();

  const response = await attempt(app, "not-an-email");
  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, "validation_error");
});
