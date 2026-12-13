import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

const headers = (token = "customer-token") => ({
  Authorization: `Bearer ${token}`,
});

const CUSTOMER_ID = "11111111-1111-1111-1111-111111111111";

function addVerifiedFactor(
  ctx: ReturnType<typeof createTestContext>,
): void {
  ctx.mfaFactors.set(CUSTOMER_ID, [
    {
      id: "factor-1",
      type: "totp",
      status: "verified",
      friendlyName: "Authenticator",
      createdAt: new Date().toISOString(),
    },
  ]);
}

async function issueRecoveryCodes(
  ctx: ReturnType<typeof createTestContext>,
): Promise<string[]> {
  addVerifiedFactor(ctx);
  const response = await request(ctx.app)
    .post("/api/v1/account/mfa/recovery-codes")
    .set(headers("mfa-verified-token"));

  assert.equal(response.status, 200);
  return response.body.data.codes as string[];
}

test("MFA status is available from an aal1 session before verification", async () => {
  const ctx = createTestContext();

  const response = await request(ctx.app)
    .get("/api/v1/account/mfa/status")
    .set(headers("mfa-pending-token"));

  assert.equal(response.status, 200);
  assert.equal(response.body.data.enabled, false);
  assert.equal(response.body.data.aal, "aal1");
  assert.equal(response.body.data.recoveryCodesRemaining, 0);
});

test("an account with MFA cannot use the API from an aal1 session", async () => {
  const ctx = createTestContext();

  const pending = await request(ctx.app)
    .get("/api/v1/account/settings")
    .set(headers("mfa-pending-token"));
  const verified = await request(ctx.app)
    .get("/api/v1/account/settings")
    .set(headers("mfa-verified-token"));

  assert.equal(pending.status, 403);
  assert.equal(pending.body.error.code, "mfa_required");
  assert.equal(verified.status, 200);
});

test("enrollment completion requires a verified authenticator factor", async () => {
  const ctx = createTestContext();

  const response = await request(ctx.app)
    .post("/api/v1/account/mfa/enrollment-complete")
    .set(headers("mfa-verified-token"));

  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, "conflict");
});

test("enrollment completion records an audit event and security notification", async () => {
  const ctx = createTestContext();
  addVerifiedFactor(ctx);

  const response = await request(ctx.app)
    .post("/api/v1/account/mfa/enrollment-complete")
    .set(headers("mfa-verified-token"));

  assert.equal(response.status, 200);
  assert.equal(response.body.data.enabled, true);

  const audit = ctx.calls.audit ?? [];
  assert.ok(
    audit.some(
      (entry) =>
        (entry[0] as { action: string }).action === "account.mfa.enabled",
    ),
  );

  assert.equal(ctx.notifications.length, 1);
  assert.equal(ctx.notifications[0]!.category, "security_alert");
});

test("recovery codes are single-use, hashed at rest and never repeated", async () => {
  const ctx = createTestContext();
  const codes = await issueRecoveryCodes(ctx);

  assert.equal(codes.length, 5);
  assert.equal(new Set(codes).size, codes.length);
  for (const code of codes) {
    assert.match(code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  }

  // Only salted hashes are persisted; the plaintext never appears in storage.
  assert.equal(ctx.recoveryCodes.length, 5);
  for (const row of ctx.recoveryCodes) {
    assert.match(row.codeHash, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
    for (const code of codes) {
      assert.ok(!row.codeHash.includes(code.replace("-", "")));
    }
  }

  const status = await request(ctx.app)
    .get("/api/v1/account/mfa/status")
    .set(headers("mfa-verified-token"));
  assert.equal(status.body.data.recoveryCodesRemaining, 5);
  assert.equal(status.body.data.enabled, true);
});

test("a valid recovery code removes MFA and cannot be reused", async () => {
  const ctx = createTestContext();
  const codes = await issueRecoveryCodes(ctx);

  const recovered = await request(ctx.app)
    .post("/api/v1/account/mfa/recover")
    .set(headers("mfa-pending-token"))
    .send({ code: codes[0] });

  assert.equal(recovered.status, 200);
  assert.equal(recovered.body.data.recovered, true);
  assert.equal(recovered.body.data.factorsDeleted, 1);
  assert.equal(ctx.mfaFactors.get(CUSTOMER_ID)?.length ?? 0, 0);
  assert.equal(ctx.recoveryCodes.length, 0);

  const reused = await request(ctx.app)
    .post("/api/v1/account/mfa/recover")
    .set(headers("mfa-pending-token"))
    .send({ code: codes[0] });

  assert.equal(reused.status, 200);
  assert.equal(reused.body.data.recovered, false);

  const audit = ctx.calls.audit ?? [];
  assert.ok(
    audit.some(
      (entry) =>
        (entry[0] as { action: string }).action === "account.mfa.recovery-used",
    ),
  );
  assert.ok(
    audit.some(
      (entry) =>
        (entry[0] as { action: string }).action ===
        "account.mfa.recovery-failed",
    ),
  );
});

test("an invalid recovery code is rejected without removing MFA", async () => {
  const ctx = createTestContext();
  await issueRecoveryCodes(ctx);

  const response = await request(ctx.app)
    .post("/api/v1/account/mfa/recover")
    .set(headers("mfa-pending-token"))
    .send({ code: "AAAAA-BBBBB" });

  assert.equal(response.status, 200);
  assert.equal(response.body.data.recovered, false);
  assert.equal(ctx.mfaFactors.get(CUSTOMER_ID)?.length ?? 0, 1);
  assert.equal(ctx.recoveryCodes.length, 5);
});

test("disabling MFA requires a verified aal2 session", async () => {
  const ctx = createTestContext();
  addVerifiedFactor(ctx);

  const pending = await request(ctx.app)
    .post("/api/v1/account/mfa/disable")
    .set(headers("mfa-pending-token"));
  assert.equal(pending.status, 403);
  assert.equal(pending.body.error.code, "mfa_required");

  const verified = await request(ctx.app)
    .post("/api/v1/account/mfa/disable")
    .set(headers("mfa-verified-token"));

  assert.equal(verified.status, 200);
  assert.equal(verified.body.data.disabled, true);
  assert.equal(verified.body.data.factorsDeleted, 1);
  assert.equal(ctx.mfaFactors.get(CUSTOMER_ID)?.length ?? 0, 0);
});

test("generating recovery codes requires a verified aal2 session", async () => {
  const ctx = createTestContext();
  addVerifiedFactor(ctx);

  const pending = await request(ctx.app)
    .post("/api/v1/account/mfa/recovery-codes")
    .set(headers("mfa-pending-token"));

  assert.equal(pending.status, 403);
  assert.equal(pending.body.error.code, "mfa_required");
  assert.equal(ctx.recoveryCodes.length, 0);
});

test("MFA endpoints reject unauthenticated requests", async () => {
  const ctx = createTestContext();

  const status = await request(ctx.app).get("/api/v1/account/mfa/status");
  const enroll = await request(ctx.app).post(
    "/api/v1/account/mfa/enrollment-complete",
  );
  const recover = await request(ctx.app)
    .post("/api/v1/account/mfa/recover")
    .send({ code: "AAAAA-BBBBB" });

  assert.equal(status.status, 401);
  assert.equal(enroll.status, 401);
  assert.equal(recover.status, 401);
});
