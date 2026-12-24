import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { UpdateNotice } from "@/components/update-notice";
import "./globals.css";

const nunito = Nunito({
  variable: "--font-rounded-sans",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800", "900"],
});

export const metadata: Metadata = {
  title: "VendBench — Vending Machine Tycoon",
  description:
    "Run a 30-day vending machine business from your phone, stocking glass-front cabinets, tuning prices, and racing 3 deterministic AI Ghost Rivals.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "VendBench",
  },
};

export const viewport: Viewport = {
  themeColor: "#E5D5B8",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${nunito.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-[#E5D5B8] font-sans text-[#2D1E17]">
        {children}
        <UpdateNotice />
        <Analytics />
      </body>
    </html>
  );
}
