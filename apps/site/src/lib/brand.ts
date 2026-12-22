import type { CSSProperties } from "react";
import config from "../../../../brand.config.json";

export const brand = config;

/** Near-black or white, whichever reads better on the given hex color (#RGB or #RRGGBB). */
function readableOn(hex: string): string {
  const digits = hex.replace("#", "");
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join("") : digits;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#141417" : "#FFFFFF";
}

/** The brand colors as CSS variables on <html>; globals.css maps them to Tailwind colors. */
export const brandStyle = {
  "--brand-primary": brand.colors.primary,
  "--brand-on-primary": readableOn(brand.colors.primary),
  "--brand-accent": brand.colors.accent,
  "--brand-on-accent": readableOn(brand.colors.accent),
  "--brand-background": brand.colors.background,
  "--brand-surface": brand.colors.surface,
  "--brand-text": brand.colors.text,
  "--brand-muted": brand.colors.muted,
} as CSSProperties;
