import { ImageResponse } from "next/og";
import { content } from "@/content";
import { brand } from "@/lib/brand";

export const alt = `${brand.name}: ${brand.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The share card: the struck alternatives and the headline, on the brand background. */
export default function OpenGraphImage() {
  const { hero } = content;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: brand.colors.background, color: brand.colors.text, fontSize: 84, fontWeight: 700, letterSpacing: -3, lineHeight: 1.05 }}>
        <div style={{ display: "flex", fontSize: 28, letterSpacing: 4, color: brand.colors.primary, marginBottom: 32 }}>{brand.name.toUpperCase()}</div>
        {hero.struck.map((line) => (
          <div key={line} style={{ display: "flex", fontSize: 50, letterSpacing: -1.5, color: brand.colors.muted, textDecoration: "line-through", textDecorationColor: "#1FA2E8" }}>
            {line}
          </div>
        ))}
        <div style={{ display: "flex", marginTop: 16 }}>{hero.title.slice(0, -1).join(" ")}</div>
        <div style={{ display: "flex", color: brand.colors.primary }}>{hero.title.at(-1)}</div>
      </div>
    ),
    size,
  );
}
