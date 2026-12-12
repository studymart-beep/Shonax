import test from "node:test";
import assert from "node:assert/strict";
import {
  API_BASE_ENV_KEYS,
  normalizeApiBaseUrl,
  resolveApiBaseUrl,
} from "../src/lib/api/config";
import { checkApiConfig } from "../src/lib/api/config-check";

const PRODUCTION_API = "https://shonax.onrender.com";

test("the frontend reads exactly the documented API base variables", () => {
  assert.deepEqual(API_BASE_ENV_KEYS, [
    "SHONAX_API_URL",
    "NEXT_PUBLIC_API_URL",
  ]);
});

test("SHONAX_API_URL is preferred for server-side requests", () => {
  const config = resolveApiBaseUrl({
    SHONAX_API_URL: "https://api.example.com",
    NEXT_PUBLIC_API_URL: "https://public.example.com",
  });

  assert.equal(config.status, "configured");
  assert.equal(config.source, "SHONAX_API_URL");
  assert.equal(config.baseUrl, "https://api.example.com");
});

test("NEXT_PUBLIC_API_URL is the browser/server fallback", () => {
  const config = resolveApiBaseUrl({
    NEXT_PUBLIC_API_URL: "https://api.example.com",
  });

  assert.equal(config.status, "configured");
  assert.equal(config.source, "NEXT_PUBLIC_API_URL");
  assert.equal(config.baseUrl, "https://api.example.com");
});

test("production API values resolve without extra path segments", () => {
  const config = resolveApiBaseUrl({
    SHONAX_API_URL: PRODUCTION_API,
    NEXT_PUBLIC_API_URL: PRODUCTION_API,
  });

  assert.equal(config.baseUrl, PRODUCTION_API);
});

test("whitespace, trailing slashes and a pasted /api/v1 suffix are normalized", () => {
  assert.equal(
    normalizeApiBaseUrl(`  ${PRODUCTION_API}/  `),
    PRODUCTION_API,
  );
  assert.equal(
    normalizeApiBaseUrl(`${PRODUCTION_API}/api/v1/`),
    PRODUCTION_API,
  );
  assert.equal(
    normalizeApiBaseUrl(`${PRODUCTION_API}/api/v1`),
    PRODUCTION_API,
  );
});

test("missing values report missing, not invalid", () => {
  const config = resolveApiBaseUrl({
    SHONAX_API_URL: "   ",
    NEXT_PUBLIC_API_URL: "",
  });

  assert.deepEqual(config, {
    baseUrl: null,
    status: "missing",
    source: null,
  });
});

test("malformed values report invalid instead of silently disconnecting", () => {
  for (const value of [
    "not-a-url",
    "ftp://shonax.onrender.com",
    "https://shonax.onrender.com?token=secret",
    "https://user:pass@shonax.onrender.com",
  ]) {
    const config = resolveApiBaseUrl({ SHONAX_API_URL: value });
    assert.equal(config.status, "invalid", value);
    assert.equal(config.baseUrl, null, value);
  }
});

test("a valid fallback is used when the preferred value is blank", () => {
  const config = resolveApiBaseUrl({
    SHONAX_API_URL: "  ",
    NEXT_PUBLIC_API_URL: PRODUCTION_API,
  });

  assert.equal(config.status, "configured");
  assert.equal(config.source, "NEXT_PUBLIC_API_URL");
  assert.equal(config.baseUrl, PRODUCTION_API);
});

test("an invalid preferred value does not hide a valid fallback", () => {
  const config = resolveApiBaseUrl({
    SHONAX_API_URL: "not-a-url",
    NEXT_PUBLIC_API_URL: PRODUCTION_API,
  });

  assert.equal(config.status, "configured");
  assert.equal(config.source, "NEXT_PUBLIC_API_URL");
  assert.equal(config.baseUrl, PRODUCTION_API);
});

test("the production deployment config resolves server and browser URLs", () => {
  const result = checkApiConfig({
    SHONAX_API_URL: PRODUCTION_API,
    NEXT_PUBLIC_API_URL: PRODUCTION_API,
  });

  assert.deepEqual(result.problems, []);
  assert.equal(result.server.baseUrl, PRODUCTION_API);
  assert.equal(result.server.source, "SHONAX_API_URL");
  assert.equal(result.public.baseUrl, PRODUCTION_API);
  assert.equal(result.public.source, "NEXT_PUBLIC_API_URL");
});

test("the production build check reports both missing variable names", () => {
  const result = checkApiConfig({});

  assert.equal(result.problems.length, 2);
  assert.match(result.problems.join("\n"), /SHONAX_API_URL/);
  assert.match(result.problems.join("\n"), /NEXT_PUBLIC_API_URL/);
});

test("the production build check requires the browser API URL", () => {
  const result = checkApiConfig({ SHONAX_API_URL: PRODUCTION_API });

  assert.equal(result.server.status, "configured");
  assert.equal(result.public.status, "missing");
  assert.deepEqual(result.problems, [
    "NEXT_PUBLIC_API_URL is missing. Guest checkout cannot reach the backend from the browser.",
  ]);
});

test("a public API URL also satisfies the server-side fallback", () => {
  const result = checkApiConfig({ NEXT_PUBLIC_API_URL: PRODUCTION_API });

  assert.deepEqual(result.problems, []);
  assert.equal(result.server.source, "NEXT_PUBLIC_API_URL");
});

test("browser configuration never reads the server-only variable", () => {
  const result = checkApiConfig({ SHONAX_API_URL: PRODUCTION_API });

  assert.equal(result.public.baseUrl, null);
  assert.equal(result.public.status, "missing");
});

test("the production build check rejects an invalid API URL", () => {
  const result = checkApiConfig({
    SHONAX_API_URL: "not-a-url",
    NEXT_PUBLIC_API_URL: "https://shonax.onrender.com?token=secret",
  });

  assert.equal(result.server.status, "invalid");
  assert.equal(result.public.status, "invalid");
  assert.equal(result.problems.length, 2);
});
