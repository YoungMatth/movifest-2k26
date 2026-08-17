import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource/barlow-condensed/900.css";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://movifest.example"),
  title: {
    default: "MOVIFEST 2K26 — 3v3 OPEN",
    template: "%s — MOVIFEST 2K26",
  },
  description: "Live scores, schedule and standings for MOVIFEST 2K26 — 3v3 OPEN, September 3, 2026.",
  applicationName: "MOVIFEST 2K26",
  openGraph: {
    title: "MOVIFEST 2K26 — 3v3 OPEN",
    description: "9 minutes. First to 21. One court-side home for the full tournament.",
    type: "website",
    locale: "it_IT",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#101010",
  colorScheme: "dark light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="it">
      <body>
        <a className="skip-link" href="#main-content">Vai al contenuto</a>
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}

