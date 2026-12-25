import type { Metadata } from "next";
import { DownloadOptions } from "@/components/public/download-options";
import { publicPageMetadata } from "@/lib/seo";

export const metadata: Metadata = publicPageMetadata({
  title: "Download the App",
  ogTitle: "Download the SHONAX App",
  description:
    "Download the native SHONAX app to manage payment links, payments and reports. Installers are shown only when a verified release is available.",
  path: "/download",
});

export default function DownloadPage() {
  return (
    <main className="min-h-screen bg-[#f8f7f2] px-5 py-14 sm:px-8 sm:py-20">
      <div className="mx-auto w-full max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
          SHONAX Mobile
        </p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-brand-text sm:text-4xl">
          Payments Made Simple, in your pocket.
        </h1>
        <p className="mt-4 text-sm leading-7 text-ink/70 sm:text-base">
          Manage payment links, payments, reports, payouts and account settings
          from a native app. SHONAX never asks for card details inside the app —
          payments always finish on the secure hosted checkout page.
        </p>

        <div className="mt-10">
          <DownloadOptions />
        </div>

        <p className="mt-8 text-xs leading-6 text-ink/60">
          Download links are shown only after the corresponding release has been
          verified. The Android package is signed with the SHONAX release key;
          iOS availability requires Apple review.
        </p>
      </div>
    </main>
  );
}
