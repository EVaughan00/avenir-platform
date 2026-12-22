import { ImageResponse } from "next/og";
import { brand, brandStyle } from "@/lib/brand";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

/** The brand initial on the primary color. */
export default function Icon() {
  const style = brandStyle as Record<string, string>;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 14, background: brand.colors.primary, color: style["--brand-on-primary"], fontSize: 40, fontWeight: 700 }}>
        {brand.name.charAt(0)}
      </div>
    ),
    size,
  );
}
