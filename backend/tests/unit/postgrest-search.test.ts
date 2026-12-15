import test from "node:test";
import assert from "node:assert/strict";
import { sanitizePostgrestSearch } from "../../src/server/data/postgrest-search.js";

test("filter metacharacters are removed from search terms", () => {
  assert.equal(sanitizePostgrestSearch("Smith, John"), "Smith John");
  assert.equal(sanitizePostgrestSearch("a(b)c"), "a b c");
  assert.equal(sanitizePostgrestSearch('say "hi"'), "say hi");
  assert.equal(sanitizePostgrestSearch("back\\slash"), "back slash");
});

test("ordinary search text and LIKE wildcards are preserved", () => {
  assert.equal(sanitizePostgrestSearch("john@example.com"), "john@example.com");
  assert.equal(sanitizePostgrestSearch("50% off"), "50% off");
  assert.equal(sanitizePostgrestSearch("  spaced   out  "), "spaced out");
});

test("a term made only of syntax becomes empty", () => {
  assert.equal(sanitizePostgrestSearch("(),"), "");
});
