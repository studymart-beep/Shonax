import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: {
    default: "SHONAX — Payments Made Simple.",
    template: "%s | SHONAX",
  },
  description:
    "SHONAX brings payment links, collections, customers and payment records into one focused workspace.",
  applicationName: "SHONAX",
  keywords: ["SHONAX", "payments", "payment collection", "fintech", "Royce"],
  openGraph: {
    title: "SHONAX — Payments Made Simple.",
    description:
      "Create payment links, collect payments online and manage payment records with SHONAX.",
    siteName: "SHONAX",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#103D32",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
