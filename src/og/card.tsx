import { ImageResponse } from "next/og";

/** Social preview images (1200×630), generated at build time for every page. */
export const ogSize = { width: 1200, height: 630 };
export const ogContentType = "image/png";

export function ogCard({
  eyebrow,
  title,
  subtitle,
  warm = false,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  warm?: boolean;
}) {
  const sun = warm ? 300 : 120;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          padding: "64px 72px",
          background: warm ? "#110f1d" : "#0b1020",
          color: "#f1f5ff",
          position: "relative",
        }}
      >
        {/* The sun: the system's light source. */}
        <div
          style={{
            position: "absolute",
            right: warm ? 120 : 150,
            top: warm ? 40 : 70,
            width: sun * 2.4,
            height: sun * 2.4,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(246,183,142,0.45) 0%, rgba(246,183,142,0) 65%)",
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            right: (warm ? 120 : 150) + sun * 0.7,
            top: (warm ? 40 : 70) + sun * 0.7,
            width: sun,
            height: sun,
            borderRadius: "50%",
            background: "#fde1c6",
            boxShadow: "0 0 0 8px #f6b78e",
            display: "flex",
          }}
        />
        {!warm && (
          <div
            style={{
              position: "absolute",
              right: 60,
              bottom: -160,
              width: 420,
              height: 420,
              borderRadius: "50%",
              background: "#172a42",
              boxShadow: "inset 40px 30px 0 0 #2a5164, 0 0 0 6px #0b1020, -4px -4px 0 6px #9ce8dd",
              display: "flex",
            }}
          />
        )}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            background: "#141e32",
            border: "6px solid #2d4059",
            padding: "40px 48px",
            maxWidth: 820,
          }}
        >
          <div style={{ fontSize: 26, letterSpacing: 4, textTransform: "uppercase", color: warm ? "#f6b78e" : "#9ce8dd" }}>
            {eyebrow}
          </div>
          <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.1, marginTop: 16 }}>{title}</div>
          <div style={{ fontSize: 30, color: "#b7c6d7", marginTop: 20, lineHeight: 1.35 }}>{subtitle}</div>
        </div>
      </div>
    ),
    ogSize,
  );
}
