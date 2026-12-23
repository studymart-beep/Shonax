"use client";

import { useState, useSyncExternalStore } from "react";
import { buttonClasses } from "@/components/ui/button";
import {
  CheckIcon,
  DownloadIcon,
  InfoIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";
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
} from "@/lib/downloads/android";

const APK_DETAILS: [string, string][] = [
  ["File", APK_FILE_NAME],
  ["Version", APK_VERSION],
  ["Size", APK_SIZE_LABEL],
  ["Platform", APK_PLATFORM_LABEL],
];

const DOWNLOAD_EVENT = "shonax-apk-download-changed";
const noSubscription = () => () => {};

function readStoredDownload(apkUrl: string): number | null {
  try {
    const stored = window.localStorage.getItem(downloadStorageKey(apkUrl));
    if (!stored) return null;
    const value = Number(stored);
    return Number.isFinite(value) ? value : null;
  } catch {
    // Private mode or storage disabled: downloading still works.
    return null;
  }
}

function rememberDownload(apkUrl: string): void {
  try {
    window.localStorage.setItem(
      downloadStorageKey(apkUrl),
      String(Date.now()),
    );
    window.dispatchEvent(new Event(DOWNLOAD_EVENT));
  } catch {
    // Ignore storage failures.
  }
}

function subscribeDownload(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(DOWNLOAD_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(DOWNLOAD_EVENT, callback);
  };
}

function subscribeNetwork(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function AndroidDownload({ apkUrl }: { apkUrl: string }) {
  const isAndroid = useSyncExternalStore(
    noSubscription,
    () => isAndroidUserAgent(navigator.userAgent),
    () => false,
  );
  const online = useSyncExternalStore(
    subscribeNetwork,
    () => navigator.onLine,
    () => true,
  );
  const recentDownload = useSyncExternalStore(
    subscribeDownload,
    () => isRecentDownload(readStoredDownload(apkUrl), Date.now()),
    () => false,
  );
  const [startedThisVisit, setStartedThisVisit] = useState(false);

  const started = startedThisVisit || recentDownload;
  const offline = !online;

  function startDownload() {
    if (!navigator.onLine) return;
    rememberDownload(apkUrl);
    setStartedThisVisit(true);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line/70 bg-white p-5 shadow-[0_14px_35px_-24px_rgba(16,61,50,0.4)]">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#dff0e2] text-brand-text">
            <DownloadIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-brand-text">Android</h3>
            <p className="mt-1 text-xs leading-5 text-ink/65">
              {offline
                ? "You are offline. Reconnect to download the SHONAX app."
                : started
                  ? "Your download has started. Finish installing it with the steps below."
                  : "Download the official SHONAX Android app directly. No sign-in or store account is needed."}
            </p>

            {offline ? (
              <p
                role="alert"
                className="mt-2 rounded-xl bg-[#FCE7E7] px-3 py-2 text-[11px] font-medium text-[#B42318]"
              >
                The download cannot start without an internet connection.
                Nothing was downloaded.
              </p>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <a
                href={apkUrl}
                download={APK_FILE_NAME}
                type={APK_MIME_TYPE}
                onClick={startDownload}
                className={buttonClasses("primary", "sm")}
              >
                <DownloadIcon className="h-4 w-4" aria-hidden="true" />
                {started ? "Download again" : "Download for Android"}
              </a>

              {isAndroid && started ? (
                <a
                  href={OPEN_DOWNLOADS_INTENT}
                  className={buttonClasses("secondary", "sm")}
                >
                  Open Downloads
                </a>
              ) : null}
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-ivory/70 px-3 py-2.5 text-[11px] sm:grid-cols-4">
              {APK_DETAILS.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-ink/45">{label}</dt>
                  <dd className="mt-0.5 break-words font-semibold leading-4 text-ink/75">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>

            {!isAndroid ? (
              <p className="mt-2 text-[11px] leading-5 text-ink/45">
                The APK installs on Android phones and tablets only.
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {started ? (
        <div className="rounded-2xl border border-line/70 bg-white p-5 shadow-[0_14px_35px_-24px_rgba(16,61,50,0.4)]">
          <div className="flex items-center gap-2">
            <CheckIcon className="h-4 w-4 text-brand-text" aria-hidden="true" />
            <h4 className="text-sm font-bold text-brand-text">
              Finish installing SHONAX
            </h4>
          </div>

          <ol className="mt-3 space-y-2.5 text-xs leading-5 text-ink/70">
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[10px] font-bold text-brand-text">
                1
              </span>
              Wait for <span className="font-semibold">{APK_FILE_NAME}</span> to
              finish downloading (check your notification shade).
            </li>
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[10px] font-bold text-brand-text">
                2
              </span>
              Open the downloaded file from the notification or your Downloads.
            </li>
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[10px] font-bold text-brand-text">
                3
              </span>
              If Android asks, allow “Install unknown apps” for your browser,
              then tap Install.
            </li>
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[10px] font-bold text-brand-text">
                4
              </span>
              Open SHONAX and sign in with your existing account. Your data is
              kept when updating.
            </li>
          </ol>

          <div className="mt-4 flex items-start gap-2 rounded-xl bg-[#E3F4E8] px-3 py-2.5 text-[11px] leading-5 text-[#1F5B3A]">
            <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p>
              Android decides whether the installer opens automatically; no
              website can install an app silently. If Chrome warns about
              downloading an APK, choose “Download anyway”. If the download
              failed or was interrupted, tap Download again above.
            </p>
          </div>

          <div className="mt-3 flex items-center gap-2 text-[11px] text-ink/50">
            <ShieldCheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Only install SHONAX from this official page.
          </div>
        </div>
      ) : null}
    </div>
  );
}
