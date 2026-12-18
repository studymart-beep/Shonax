import { ArrowUpRightIcon, CheckIcon, DownloadIcon, ShieldCheckIcon } from "@/components/ui/icons";
import { buttonClasses } from "@/components/ui/button";

type DownloadOptionsProps = {
  compact?: boolean;
};

/**
 * Honest app download states. Links are rendered only when an environment
 * value has been explicitly configured; no unverified badge or dead link.
 */
export function DownloadOptions({ compact = false }: DownloadOptionsProps) {
  const androidApkUrl = process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim();
  const appStoreUrl = process.env.NEXT_PUBLIC_IOS_APP_STORE_URL?.trim();
  const testFlightUrl = process.env.NEXT_PUBLIC_IOS_TESTFLIGHT_URL?.trim();

  const androidReady = Boolean(androidApkUrl);
  const appStoreReady = Boolean(appStoreUrl);
  const testFlightReady = Boolean(testFlightUrl);

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      <div className="rounded-2xl border border-line/70 bg-white p-5 shadow-[0_14px_35px_-24px_rgba(16,61,50,0.4)]">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#dff0e2] text-brand-text">
            <DownloadIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-brand-text">Android</h3>
            <p className="mt-1 text-xs leading-5 text-ink/65">
              {androidReady
                ? "A verified release build is available for direct install."
                : "A native release is being verified. The download appears here once installation is confirmed."}
            </p>
            {androidReady ? (
              <a
                href={androidApkUrl}
                className={`${buttonClasses("primary", "sm")} mt-3`}
                rel="noopener noreferrer"
              >
                Download Android App
                <ArrowUpRightIcon className="h-4 w-4" aria-hidden="true" />
              </a>
            ) : (
              <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#f2f5f1] px-3 py-1.5 text-xs font-semibold text-ink/60">
                <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Coming after device verification
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-line/70 bg-white p-5 shadow-[0_14px_35px_-24px_rgba(16,61,50,0.4)]">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fdf0e7] text-accent">
            <ShieldCheckIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-brand-text">iPhone &amp; iPad</h3>
            <p className="mt-1 text-xs leading-5 text-ink/65">
              {appStoreReady
                ? "The native app is available on the App Store."
                : testFlightReady
                  ? "A TestFlight build is available for invited testers."
                  : "The native iOS app is in preparation. No App Store or TestFlight link is shown until it is published."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {appStoreReady ? (
                <a
                  href={appStoreUrl}
                  className={buttonClasses("primary", "sm")}
                  rel="noopener noreferrer"
                >
                  Open in App Store
                  <ArrowUpRightIcon className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : null}
              {testFlightReady ? (
                <a
                  href={testFlightUrl}
                  className={buttonClasses("secondary", "sm")}
                  rel="noopener noreferrer"
                >
                  Join TestFlight
                  <ArrowUpRightIcon className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : null}
              {!appStoreReady && !testFlightReady ? (
                <p className="inline-flex items-center gap-2 rounded-full bg-[#f2f5f1] px-3 py-1.5 text-xs font-semibold text-ink/60">
                  <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  Not published yet
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
