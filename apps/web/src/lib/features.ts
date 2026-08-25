/**
 * Bench feature flags. The three.js exploded view is shipped in @resolver/ui but stays behind
 * a flag until the per-family modelling and WebGL fallbacks are proven on the bench hardware:
 * set VITE_THREE_VIEW=1 to show the 2D/3D toggle.
 */
export const features = {
  threeView: import.meta.env.VITE_THREE_VIEW === "1",
} as const;
