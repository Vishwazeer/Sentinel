import { ImageResponse } from "next/og";

export const alt = "Sentinel — Every backup, every threat, one glance.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const bars = [96, 97, 95, 98, 97, 96, 97, 98, 97, 96, 98, 97, 97, 96, 97, 98, 97, 96, 97, 98, 97, 97, 98, 96, 88, 84, 91, 96, 97, 98];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#0B0D10",
          color: "#E6EAEE",
          backgroundImage: "linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="56" height="56" viewBox="0 0 24 24" fill="none">
            <rect x="1.5" y="1.5" width="21" height="21" rx="5.5" stroke="#2DD4BF" strokeWidth="1.6" />
            <path d="M5.5 10.5a8 8 0 0 1 8 8" stroke="#2DD4BF" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M5.5 5.5a13 13 0 0 1 13 13" stroke="#2DD4BF" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
            <circle cx="6.2" cy="17.8" r="1.7" fill="#2DD4BF" />
          </svg>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>Sentinel</div>
            <div style={{ fontSize: 22, color: "#5F6B76" }}>Cyber-resilience console</div>
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 64, fontWeight: 700, letterSpacing: -2, maxWidth: 900, lineHeight: 1.1 }}>
          Every backup, every threat, one glance.
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 90 }}>
          {bars.map((b, i) => (
            <div key={i} style={{ width: 28, height: (b - 80) * 4.5, background: b < 92 ? "#F87171" : "#2DD4BF", opacity: b < 92 ? 1 : 0.7, borderRadius: 3 }} />
          ))}
        </div>
      </div>
    ),
    size,
  );
}
