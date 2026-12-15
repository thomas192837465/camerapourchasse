import "./globals.css";
import "@fortawesome/fontawesome-svg-core/styles.css";
import localFont from "next/font/local";
import { config } from "@fortawesome/fontawesome-svg-core";
import { getSettings } from "@/lib/settings";
import { CartProvider } from "@/lib/cart-context";
import GoogleTag from "@/components/GoogleTag";
import ConsentBanner from "@/components/ConsentBanner";

config.autoAddCss = false;

// Polices auto-hébergées (fichiers servis par le site lui-même, aucun appel à Google Fonts :
// plus rapide au premier affichage et sans transfert d'IP vers Google — conforme RGPD).
const fontBody = localFont({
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
const fontHeading = localFont({
  src: [
    { path: "../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2", weight: "600" },
    { path: "../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2", weight: "700" },
    { path: "../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2", weight: "800" },
  ],
  variable: "--font-heading",
  display: "swap",
});

// Logo : Teko 700.
const fontLogo = localFont({
  src: [{ path: "../node_modules/@fontsource/teko/files/teko-latin-700-normal.woff2", weight: "700" }],
  variable: "--font-logo",
  display: "swap",
});

const fontDisplay = localFont({
  src: [
    { path: "../node_modules/@fontsource/big-shoulders-stencil-display/files/big-shoulders-stencil-display-latin-700-normal.woff2", weight: "700" },
    { path: "../node_modules/@fontsource/big-shoulders-stencil-display/files/big-shoulders-stencil-display-latin-800-normal.woff2", weight: "800" },
    { path: "../node_modules/@fontsource/big-shoulders-stencil-display/files/big-shoulders-stencil-display-latin-900-normal.woff2", weight: "900" },
  ],
  variable: "--font-display",
  display: "swap",
  fallback: ["Arial Narrow", "system-ui", "sans-serif"],
});

export const revalidate = 60;

// Sans cette balise, certains navigateurs mobiles (surtout Android) supposent une largeur de bureau
// par défaut et zooment la page pour compenser — d'où un rendu correct sur certains téléphones et
// "trop zoomé" sur d'autres, selon la façon dont chaque navigateur comble cette absence.
export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata() {
  const seo = await getSettings("seo");
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://www.wildtrail.fr"),
    title: {
      default: seo.siteTitle,
      template: seo.titleTemplate,
    },
    description: seo.defaultMetaDescription,
    // Favicon WildTrail (15/12/2026) : « W » sable sur vert foncé, fichiers statiques dans public/.
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "48x48" },
        { url: "/icon.svg", type: "image/svg+xml" },
      ],
      apple: "/apple-icon.png",
    },
    openGraph: {
      title: seo.siteTitle,
      description: seo.defaultMetaDescription,
      images: seo.ogImage ? [seo.ogImage] : [],
      locale: "fr_FR",
      type: "website",
    },
  };
}

function themeToCssVars(theme) {
  return `:root{
    --green-900:${theme.green900};
    --green-800:${theme.green800};
    --green-700:${theme.green700};
    --green-600:${theme.green600};
    --green-500:${theme.green500};
    --green-100:${theme.green100};
    --green-50:${theme.green50};
    --gold:${theme.gold};
    --ink:${theme.ink};
    --ink-soft:${theme.inkSoft};
    --ink-faint:${theme.inkFaint};
    --bg:${theme.bg};
    --card:${theme.card};
    --border:${theme.border};
    --accent:${theme.accent};
    --accent-hover:${theme.accentHover};
    --accent-ink:${theme.accentInk};
    --forest:${theme.forest};
  }`;
}

export default async function RootLayout({ children }) {
  const theme = await getSettings("themeV2");

  return (
    <html lang="fr" data-scroll-behavior="smooth">
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeToCssVars(theme) }} />
      </head>
      <body className={`${fontBody.variable} ${fontDisplay.variable} ${fontHeading.variable} ${fontLogo.variable}`}>
        <CartProvider>{children}</CartProvider>
        <GoogleTag />
        <ConsentBanner />
      </body>
    </html>
  );
}
