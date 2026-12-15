import test from "node:test";
import assert from "node:assert/strict";
import { resolveThemePreference } from "../src/lib/theme.js";

test("system appearance never overrides the Light default", () => {
  assert.equal(resolveThemePreference(undefined), "light");
  assert.equal(resolveThemePreference(null), "light");
  assert.equal(resolveThemePreference(""), "light");
  assert.equal(resolveThemePreference("system"), "light");
  assert.equal(resolveThemePreference("light"), "light");
});

test("an explicit Dark choice is preserved", () => {
  assert.equal(resolveThemePreference("dark"), "dark");
});
