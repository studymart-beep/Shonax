/**
 * Android APK download helpers.
 *
 * A website can start a download, but it cannot see when the browser finished
 * it, and Android does not let a web page launch the package installer with a
 * downloaded file. The UI therefore never claims more than "download
 * started" and guides the user to the installer instead.
 */

export const APK_FILE_NAME = "SHONAX.apk";
export const APK_MIME_TYPE = "application/vnd.android.package-archive";

// Update these together with each published release.
export const APK_VERSION = "1.0.1";
export const APK_SIZE_LABEL = "56.5 MB";
export const APK_PLATFORM_LABEL = "Android 10 and above";

/** How long a started download is remembered to avoid repeat downloads. */
export const RECENT_DOWNLOAD_WINDOW_MS = 24 * 60 * 60 * 1000;

export function isAndroidUserAgent(userAgent: string): boolean {
  return /android/i.test(userAgent);
}

export function isRecentDownload(
  downloadedAt: number | null,
  now: number,
  windowMs: number = RECENT_DOWNLOAD_WINDOW_MS,
): boolean {
  if (downloadedAt === null || !Number.isFinite(downloadedAt)) return false;
  const age = now - downloadedAt;
  return age >= 0 && age < windowMs;
}

/**
 * Best-effort Android intent that opens the system Downloads screen, where
 * the user can tap the finished APK. It is only offered on Android.
 */
export const OPEN_DOWNLOADS_INTENT =
  "intent://#Intent;action=android.intent.action.VIEW_DOWNLOADS;end";

/** Stable, non-revealing storage key for one APK location. */
export function downloadStorageKey(apkUrl: string): string {
  let hash = 0;
  for (let index = 0; index < apkUrl.length; index += 1) {
    hash = (hash * 31 + apkUrl.charCodeAt(index)) | 0;
  }
  return `shonax-apk-download:${Math.abs(hash)}`;
}
