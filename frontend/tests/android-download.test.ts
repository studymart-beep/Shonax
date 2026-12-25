import test from "node:test";
import assert from "node:assert/strict";
import {
  APK_FILE_NAME,
  APK_MIME_TYPE,
  APK_PLATFORM_LABEL,
  APK_SIZE_LABEL,
  APK_VERSION,
  OPEN_DOWNLOADS_INTENT,
  downloadStorageKey,
  isAndroidUserAgent,
  isRecentDownload,
} from "../src/lib/downloads/android";

test("only Android browsers are offered the installer helper", () => {
  assert.equal(
    isAndroidUserAgent(
      "Mozilla/5.0 (Linux; Android 10; Infinix X683) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36",
    ),
    true,
  );
  assert.equal(
    isAndroidUserAgent(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
    ),
    false,
  );
  assert.equal(
    isAndroidUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
    ),
    false,
  );
});

test("a started download is remembered only inside the window", () => {
  const now = 1_800_000_000_000;
  assert.equal(isRecentDownload(now - 60_000, now), true);
  assert.equal(isRecentDownload(now - 25 * 60 * 60 * 1000, now), false);
  assert.equal(isRecentDownload(null, now), false);
  assert.equal(isRecentDownload(Number.NaN, now), false);
  // A clock that moved backwards must not claim a recent download.
  assert.equal(isRecentDownload(now + 60_000, now), false);
});

test("the storage key is stable and does not reveal the APK URL", () => {
  const url = "https://cdn.example.com/releases/SHONAX.apk";
  assert.equal(downloadStorageKey(url), downloadStorageKey(url));
  assert.notEqual(downloadStorageKey(url), downloadStorageKey(`${url}?v=2`));
  assert.match(downloadStorageKey(url), /^shonax-apk-download:\d+$/);
  assert.equal(downloadStorageKey(url).includes("cdn.example.com"), false);
});

test("the APK file identity and download intent are explicit", () => {
  assert.equal(APK_FILE_NAME, "SHONAX.apk");
  assert.equal(APK_MIME_TYPE, "application/vnd.android.package-archive");
  assert.equal(APK_VERSION, "1.0.1");
  assert.equal(APK_SIZE_LABEL, "56.5 MB");
  assert.equal(APK_PLATFORM_LABEL, "Android 10 and above");
  assert.match(OPEN_DOWNLOADS_INTENT, /VIEW_DOWNLOADS/);
});
