import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { preconnect } from "react-dom";
import { MAP_STYLE_URL } from "@/lib/map-config";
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
  title: "BLR Atlas",
  description: "Discover Bengaluru, one place at a time.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Map tiles, style and fonts all come from here; open the connection early.
  // MapLibre fetches them with CORS, hence crossOrigin.
  preconnect(new URL(MAP_STYLE_URL).origin, { crossOrigin: "anonymous" });
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
