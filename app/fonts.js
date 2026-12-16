import localFont from "next/font/local";

// Polices auto-hébergées (fichiers servis par le site lui-même, aucun appel à Google Fonts :
// plus rapide au premier affichage et sans transfert d'IP vers Google — conforme RGPD).
export const fontBody = localFont({
  src: [
    { path: "../node_modules/@fontsource/barlow/files/barlow-latin-400-normal.woff2", weight: "400" },
    { path: "../node_modules/@fontsource/barlow/files/barlow-latin-500-normal.woff2", weight: "500" },
    { path: "../node_modules/@fontsource/barlow/files/barlow-latin-600-normal.woff2", weight: "600" },
    { path: "../node_modules/@fontsource/barlow/files/barlow-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-body",
  display: "swap",
  fallback: ["system-ui", "Segoe UI", "Helvetica", "Arial", "sans-serif"],
});

// Titres, prix, boutons : Barlow Condensed (lisible). Le pochoir est réservé au logo.
export const fontHeading = localFont({
  src: [
    { path: "../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2", weight: "600" },
    { path: "../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2", weight: "700" },
    { path: "../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2", weight: "800" },
  ],
  variable: "--font-heading",
  display: "swap",
});

// Logo : Teko 700.
export const fontLogo = localFont({
  src: [{ path: "../node_modules/@fontsource/teko/files/teko-latin-700-normal.woff2", weight: "700" }],
  variable: "--font-logo",
  display: "swap",
});

export const fontDisplay = localFont({
  src: [
    { path: "../node_modules/@fontsource/big-shoulders-stencil-display/files/big-shoulders-stencil-display-latin-700-normal.woff2", weight: "700" },
    { path: "../node_modules/@fontsource/big-shoulders-stencil-display/files/big-shoulders-stencil-display-latin-800-normal.woff2", weight: "800" },
    { path: "../node_modules/@fontsource/big-shoulders-stencil-display/files/big-shoulders-stencil-display-latin-900-normal.woff2", weight: "900" },
  ],
  variable: "--font-display",
  display: "swap",
  fallback: ["Arial Narrow", "system-ui", "sans-serif"],
});

export const fontVars = `${fontBody.variable} ${fontDisplay.variable} ${fontHeading.variable} ${fontLogo.variable}`;
