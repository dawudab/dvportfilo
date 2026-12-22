import type { Metadata, Viewport } from "next";
import { Manrope, Silkscreen } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/Contact";
import { SceneLayer } from "@/scene/SceneLayer";
import { site } from "@/content/site";
import { motionBootScript } from "@/scene/bus";
import "./globals.css";

// next/font downloads these at build time and serves them from this site.
const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-text",
  display: "swap",
});

const silkscreen = Silkscreen({
  weight: ["400"],
  subsets: ["latin"],
  variable: "--font-pixel",
  display: "swap",
});

// Netlify sets URL at build time. Replace once Derrick's domain is live.
const siteUrl = process.env.URL ?? process.env.SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `Derrick Parker Jr. · ${site.name}`,
    template: `%s · ${site.name}`,
  },
  description: site.description,
  openGraph: {
    siteName: site.name,
    type: "website",
    locale: "en_US",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#0b1020",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${silkscreen.variable}`} suppressHydrationWarning>
      <body>
        {/* Sets data-motion before first paint: saved choice, else the system setting. */}
        <script dangerouslySetInnerHTML={{ __html: motionBootScript }} />
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <SceneLayer />
        <SiteHeader />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
