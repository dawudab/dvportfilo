import type { Metadata, Viewport } from "next";
import { Archivo, Manrope } from "next/font/google";
import { Dashboard } from "@/ui/Dashboard";
import { FlightLayer } from "@/flight/FlightLayer";
import { site } from "@/content/site";
import { bootScript } from "@/flight/motion";
import { layoutScript } from "@/ui/layout";
import "./globals.css";

// next/font downloads these at build time and serves them from this site.
const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-text",
  display: "swap",
});

// Display face for titles and labels: Archivo, set wide.
const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-display",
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
  themeColor: "#020308",
  colorScheme: "dark",
  // Phones lay out up to the screen's edges, inside its safe areas (globals.css).
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${archivo.variable}`} suppressHydrationWarning>
      <body>
        {/* Before first paint: the motion setting, whether the 3D flight can run, and the layout. */}
        <script dangerouslySetInnerHTML={{ __html: `${bootScript};${layoutScript}` }} />
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <FlightLayer />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <Dashboard />
      </body>
    </html>
  );
}
