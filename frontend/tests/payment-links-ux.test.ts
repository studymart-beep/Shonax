import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPublicPayUrl,
  buildPublicSlugUrl,
  normalizeSiteUrl,
  resolveSiteUrl,
  siteUrlFromHeaders,
} from "../src/lib/site-url";
import {
  copyTextWithFallback,
  shareOrCopyLink,
} from "../src/lib/payments/share";
import {
  acceptForField,
  createFieldId,
  guessMimeTypeFromName,
} from "../src/lib/payments/field-types";

test("production site URL builds the public /pay URL consistently", () => {
  assert.deepEqual(
    resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://shonax.vercel.app" }),
    { siteUrl: "https://shonax.vercel.app", status: "configured" },
  );
  assert.equal(
    buildPublicPayUrl("https://shonax.vercel.app/", "lnk_abc"),
    "https://shonax.vercel.app/pay/lnk_abc",
  );
  assert.equal(
    buildPublicPayUrl("  https://shonax.vercel.app///  ", "lnk a/b"),
    "https://shonax.vercel.app/pay/lnk%20a%2Fb",
  );
  assert.equal(
    buildPublicSlugUrl("https://shonax.vercel.app/", "coursereg"),
    "https://shonax.vercel.app/p/coursereg",
  );
  assert.equal(buildPublicSlugUrl("", "coursereg"), null);
  assert.equal(normalizeSiteUrl("not-a-url"), null);
  assert.equal(normalizeSiteUrl("ftp://example.com"), null);
  assert.deepEqual(resolveSiteUrl({}), { siteUrl: null, status: "missing" });
  assert.deepEqual(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "nope" }), {
    siteUrl: null,
    status: "invalid",
  });
});

test("request origin is a fallback so share links work on previews", () => {
  const headers = {
    get(name: string): string | null {
      if (name === "x-forwarded-host") return "preview.example.com";
      if (name === "x-forwarded-proto") return "https";
      return null;
    },
  };
  assert.equal(siteUrlFromHeaders(headers), "https://preview.example.com");
  assert.equal(
    buildPublicPayUrl(siteUrlFromHeaders(headers), "lnk_1"),
    "https://preview.example.com/pay/lnk_1",
  );
});

test("native share is used when supported (Android share sheet)", async () => {
  let sharedUrl: string | null = null;
  const outcome = await shareOrCopyLink(
    { url: "https://shonax.vercel.app/pay/lnk_1", title: "Pay me" },
    {
      share: async (data) => {
        sharedUrl = data.url;
      },
      canShare: () => true,
      copyText: async () => {
        throw new Error("copy should not be called");
      },
    },
  );
  assert.equal(outcome, "shared");
  assert.equal(sharedUrl, "https://shonax.vercel.app/pay/lnk_1");
});

test("share falls back to copy when native share is unavailable", async () => {
  let copied: string | null = null;
  const outcome = await shareOrCopyLink(
    { url: "https://shonax.vercel.app/pay/lnk_2" },
    {
      canShare: () => false,
      copyText: async (value) => {
        copied = value;
      },
    },
  );
  assert.equal(outcome, "copied");
  assert.equal(copied, "https://shonax.vercel.app/pay/lnk_2");
});

test("dismissing the share sheet is not an error and does not copy", async () => {
  let copyCalled = false;
  const abort = new Error("dismissed");
  abort.name = "AbortError";
  const outcome = await shareOrCopyLink(
    { url: "https://shonax.vercel.app/pay/lnk_3" },
    {
      share: async () => {
        throw abort;
      },
      copyText: async () => {
        copyCalled = true;
      },
    },
  );
  assert.equal(outcome, "aborted");
  assert.equal(copyCalled, false);
});

test("copy failures are reported instead of silently succeeding", async () => {
  const denied = await copyTextWithFallback("https://example.com/pay/x", {
    clipboard: {
      async writeText() {
        throw new Error("denied");
      },
    },
    fallbackCopy: () => false,
  });
  assert.equal(denied, false);

  const viaFallback = await copyTextWithFallback("https://example.com/pay/x", {
    clipboard: {
      async writeText() {
        throw new Error("denied");
      },
    },
    fallbackCopy: (value) => value.length > 0,
  });
  assert.equal(viaFallback, true);
});

test("field helpers map mime types and build document accept lists", () => {
  assert.equal(guessMimeTypeFromName("receipt.pdf"), "application/pdf");
  assert.equal(guessMimeTypeFromName("notes.txt"), "");
  assert.equal(guessMimeTypeFromName("photo.jpg"), "");

  const fileAccept = acceptForField({ type: "file" });
  assert.equal(fileAccept, ".pdf");

  const pdfOnly = acceptForField({
    type: "file",
    allowedFileTypes: ["application/pdf"],
  });
  assert.equal(pdfOnly, ".pdf");
});

test("generated field ids are url-safe and unique", () => {
  const taken = new Set<string>();
  const first = createFieldId((id) => taken.has(id));
  taken.add(first);
  const second = createFieldId((id) => taken.has(id));
  assert.match(first, /^field_[A-Za-z0-9_-]+$/);
  assert.notEqual(first, second);
});
