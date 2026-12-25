#!/usr/bin/env node
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const exts = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".yml", ".yaml", ".md", ".dart", ".kt", ".kts", ".gradle", ".properties", ".xml", ".env", ".txt", ".ps1"]);
const allowExact = new Set([
  "frontend/.env.example",
  "admin/.env.example",
  "backend/tests/helpers.ts",
  "mobile_flutter/lib/app_config.dart", // contains public Supabase publishable key by design
]);

const patterns = [
  { name: "private-key", re: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g },
  { name: "aws-access-key", re: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: "github-pat", re: /\bghp_[A-Za-z0-9]{36}\b/g },
  { name: "stripe-secret", re: /\b(?:sk_live|rk_live|sk_test)_[A-Za-z0-9]{16,}\b/g },
  { name: "paystack-secret", re: /\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b/g },
  { name: "google-api-key", re: /\bAIza[0-9A-Za-z\-_]{35}\b/g },
  { name: "slack-token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  { name: "supabase-service-role-jwt", re: /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/g },
  { name: "password-assignment", re: /\b(?:password|passwd|pwd|secret|api[_-]?key|service[_-]?role[_-]?key)\s*[:=]\s*["'`](?!<|YOUR_|example|changeme|test-|placeholder|dummy|null|undefined|\$\{)[^"'`\s]{8,}/gi },
];

function listTrackedFiles() {
  const out = execSync("git ls-files -z", { cwd: root, encoding: "utf8" });
  return out.split("\0").filter(Boolean);
}

function shouldScan(file) {
  if (allowExact.has(file.replace(/\\/g, "/"))) return false;
  if (file.startsWith("mobile_flutter/build/")) return false;
  if (file.startsWith(".git/")) return false;
  const ext = path.extname(file).toLowerCase();
  return exts.has(ext) || path.basename(file).startsWith(".env");
}

function isAllowedFinding(file, name, line) {
  const normalized = file.replace(/\\/g, "/");
  if (name === "supabase-service-role-jwt") {
    // Allow the public publishable/anon key embedded in the Flutter client config.
    if (normalized === "mobile_flutter/lib/app_config.dart" && line.includes("SUPABASE_PUBLISHABLE_KEY")) return true;
    // Tests use synthetic JWT-like tokens.
    if (normalized.startsWith("backend/tests/")) return true;
    return false;
  }
  if (name === "password-assignment") {
    if (normalized.includes("test") || normalized.includes("tests/")) return true;
    if (normalized.endsWith(".md")) return true;
    if (/SUPABASE_PUBLISHABLE_KEY|NEXT_PUBLIC_|example|placeholder|process\.env|String\.fromEnvironment/.test(line)) return true;
    // Ignore common UI/form code patterns (not credential values).
    if (/\bpassword\s*[:=]\s*(?:""|''|`{0,2}|string\b|z\.|form\.|e\.|event\.|value\b|password\b|confirmPassword\b)/i.test(line)) return true;
    if (/\b(password|confirmPassword)\s*[:=]\s*(?:data\.|formData\.|values\.|input\.|state\.|useState\(|""|'' )/i.test(line)) return true;
    if (/\bname\s*=\s*["']password["']/.test(line)) return true;
    if (/\btype\s*=\s*["']password["']/.test(line)) return true;
  }
  return false;
}

const findings = [];
for (const file of listTrackedFiles()) {
  if (!shouldScan(file)) continue;
  const abs = path.join(root, file);
  let text;
  try {
    text = fs.readFileSync(abs, "utf8");
  } catch {
    continue;
  }
  if (text.includes("\u0000")) continue;
  const lines = text.split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const { name, re } of patterns) {
      re.lastIndex = 0;
      if (re.test(line) && !isAllowedFinding(file, name, line)) {
        findings.push({ file: file.replace(/\\/g, "/"), line: idx + 1, name });
      }
    }
  });
}

if (findings.length > 0) {
  console.error(`Secret scan found ${findings.length} potential issue(s):`);
  for (const f of findings) {
    console.error(`- ${f.name}: ${f.file}:${f.line}`);
  }
  process.exit(1);
}

console.log("Secret scan: no obvious secrets detected in tracked source files.");
