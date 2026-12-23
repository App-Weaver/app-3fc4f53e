import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { UpdateNotice } from "@/components/update-notice";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "VendBench — Vending Machine Tycoon",
  description:
    "Run a 30-day vending machine business from your phone, stocking glass-front cabinets, tuning prices, and racing 3 deterministic AI Ghost Rivals.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VendBench",
  },
};

export const viewport: Viewport = {
  themeColor: "#181A1F",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-[#0D0F13] text-slate-100">
        {children}
        <UpdateNotice />
        <Analytics />
      </body>
    </html>
  );
}
