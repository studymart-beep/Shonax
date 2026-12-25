import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { getSeoOrigin } from "@/lib/seo";
import { THEME_COOKIE } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(getSeoOrigin()),
  title: {
    default: "SHONAX — Payment Links & Online Payment Collection in Nigeria",
    template: "%s | SHONAX",
  },
  description:
    "Create payment links and custom payment forms, accept payments online in Nigeria in Naira, and track payment records with SHONAX.",
  applicationName: "SHONAX",
  keywords: [
    "SHONAX",
    "payment links in Nigeria",
    "accept payments online in Nigeria",
    "online payment collection",
    "payment links for Nigerian businesses",
    "custom payment forms",
    "payment records",
    "transaction tracking",
    "Naira payments",
  ],
  twitter: {
    card: "summary",
  },
};

export const viewport: Viewport = {
  themeColor: "#103D32",
  colorScheme: "light",
  // Make env(safe-area-inset-*) report real values on notched devices, so
  // the fixed bottom navigation clears the home indicator.
  viewportFit: "cover",
  // The on-screen keyboard resizes the layout instead of covering inputs and
  // leaving a fixed bottom bar floating over the keyboard.
  interactiveWidget: "resizes-content",
};

/**
 * Paint the persisted appearance before the first frame. This runs inline in
 * <head>, so it must stay tiny, dependency-free and resilient.
 *
 * Light Mode is the platform default and the device's system appearance is
 * deliberately ignored: only an explicit Dark choice produces a dark paint.
 * The default is applied synchronously, so a phone set to Dark Mode still
 * gets SHONAX in Light Mode with no dark flash.
 */
const themeScript = `(function(){try{var match=document.cookie.match(new RegExp("(?:^|; )${THEME_COOKIE}=([^;]*)"));var theme=match?decodeURIComponent(match[1]):"light";if(theme!=="dark"){theme="light";}document.documentElement.dataset.theme=theme;}catch(e){document.documentElement.dataset.theme="light";}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
