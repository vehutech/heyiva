// assets/orb/palette.ts (copy to src/components/orb/palette.ts unchanged)
// The orb's colours. They are the same values as assets/brand/tokens.css (ivahi Design System v1.0). An SVG filter
// and gradient need literal colours, so this is the one file outside tokens.css allowed to hold hex values.
export const palette = {
  canvas: "#0B1220",   // --color-canvas (neutral950)
  white: "#FFFFFF",    // neutral0
  blue300: "#8DBBFF",
  blue400: "#4D95FF",
  blue500: "#0168FF",  // --color-brand
  indigo500: "#2931D4",
  indigo700: "#1D289E",
  amber500: "#F59E0B",
} as const;
