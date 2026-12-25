import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/**
 * Social preview images (1200×630), generated at build time for every page:
 * the real view from the cockpit at that stop, captured by
 * scripts/capture-social.mjs, with the page's name set over it.
 */
export const ogSize = { width: 1200, height: 630 };
export const ogContentType = "image/png";

/**
 * The site's typefaces (app/layout.tsx), from Google Fonts at build time as
 * next/font does. The image renderer needs plain TrueType files, which are
 * what Google sends a client that isn't a browser.
 */
async function typeface(name: string, weight: 500 | 600) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${name}:wght@${weight}`)).text();
  const url = css.match(/src: url\((.+?)\) format\('truetype'\)/)?.[1];
  if (!url) throw new Error(`No TrueType file for ${name}`);
  return { name, weight, data: await (await fetch(url)).arrayBuffer() };
}
const typefaces = Promise.all([typeface("Orbitron", 600), typeface("Oxanium", 500)]);

export async function ogCard({ scene, eyebrow, title, subtitle }: { scene: string; eyebrow: string; title: string; subtitle: string }) {
  const image = readFileSync(join(process.cwd(), "src/og/scenes", `${scene}.jpg`)).toString("base64");
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", color: "#f1f5ff", fontFamily: "Oxanium", fontWeight: 500 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered to an image at build time, not a page */}
        <img src={`data:image/jpeg;base64,${image}`} width={1200} height={630} alt="" style={{ position: "absolute", top: 0, left: 0 }} />
        {/* The view behind the words darkens softly: no box. */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            display: "flex",
            backgroundImage: "linear-gradient(90deg, rgba(2,4,8,0.88) 0%, rgba(2,4,8,0.84) 38%, rgba(2,4,8,0) 52%)",
          }}
        />
        <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 0 0 64px", width: 590, textShadow: "0 2px 14px rgba(0,0,0,0.95)" }}>
          <div style={{ fontSize: 22, letterSpacing: 4, textTransform: "uppercase", color: "#9ce8dd" }}>{eyebrow}</div>
          <div style={{ fontFamily: "Orbitron", fontSize: 56, fontWeight: 600, lineHeight: 1.05, marginTop: 18 }}>{title}</div>
          <div style={{ fontSize: 28, color: "#c9d6e2", marginTop: 22, lineHeight: 1.4 }}>{subtitle}</div>
        </div>
      </div>
    ),
    { ...ogSize, fonts: await typefaces },
  );
}
