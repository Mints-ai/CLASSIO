import type { Metadata } from "next";
import { DM_Sans, Outfit, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
});

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-outfit",
});

export const metadata: Metadata = {
  title: "classio. · Sunrise Public School",
  description: "Modern student dashboard and school portal for Sunrise Public School — Class 4A.",
  icons: { icon: "/favicon.png" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en-IN"
      className={`${plusJakartaSans.variable} ${dmSans.variable} ${outfit.variable}`}
      suppressHydrationWarning
    >
      <body className={`${plusJakartaSans.className} antialiased`}>{children}</body>
    </html>
  );
}
