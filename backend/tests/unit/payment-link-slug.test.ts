import test from "node:test";
import assert from "node:assert/strict";
import {
  PAYMENT_LINK_SLUG_MAX_LENGTH,
  nextAvailableSlug,
  slugifyPaymentLinkTitle,
} from "../../src/server/data/payment-link-slug.js";

test("link titles become clean lowercase slugs", () => {
  assert.equal(slugifyPaymentLinkTitle("CourseReg"), "coursereg");
  assert.equal(slugifyPaymentLinkTitle("Course Registration 2026"), "course-registration-2026");
  assert.equal(slugifyPaymentLinkTitle("  Café   & Books!!  "), "cafe-books");
  assert.equal(slugifyPaymentLinkTitle("---"), "payment-link");
  assert.equal(slugifyPaymentLinkTitle(""), "payment-link");
  // No internal ids, underscores or camel-case variables leak into the URL.
  assert.doesNotMatch(slugifyPaymentLinkTitle("Payment lnk_ABC123 / v2"), /[A-Z_/]/);
});

test("long titles are truncated to a URL-safe length", () => {
  const slug = slugifyPaymentLinkTitle("a".repeat(200));
  assert.equal(slug.length, PAYMENT_LINK_SLUG_MAX_LENGTH);
});

test("duplicate titles get a stable numeric suffix", () => {
  assert.equal(nextAvailableSlug("coursereg", []), "coursereg");
  assert.equal(nextAvailableSlug("coursereg", ["coursereg"]), "coursereg-2");
  assert.equal(
    nextAvailableSlug("coursereg", ["coursereg", "coursereg-2"]),
    "coursereg-3",
  );
  // Case-insensitive, matching the database's lower(slug) unique index.
  assert.equal(nextAvailableSlug("coursereg", ["CourseReg"]), "coursereg-2");
});
