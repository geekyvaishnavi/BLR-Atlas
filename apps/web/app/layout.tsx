import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { preconnect } from "react-dom";
import ThemeSync from "@/components/ThemeSync";
import { MAP_STYLE_URL } from "@/lib/map-config";
import { siteUrl } from "@/lib/site-url";
import { THEME_SCRIPT } from "@/lib/theme";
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
  // Link previews need absolute URLs.
  metadataBase: siteUrl(),
  title: "BLR Atlas",
  description: "Discover Bengaluru, one place at a time.",
  openGraph: { siteName: "BLR Atlas", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Map tiles, style and fonts all come from here; open the connection early.
  // MapLibre fetches them with CORS, hence crossOrigin.
  preconnect(new URL(MAP_STYLE_URL).origin, { crossOrigin: "anonymous" });
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      // THEME_SCRIPT sets data-theme before React hydrates.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeSync />
        {children}
      </body>
    </html>
  );
}
