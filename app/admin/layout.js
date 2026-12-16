import "../globals.css";
import "@fortawesome/fontawesome-svg-core/styles.css";
import { config } from "@fortawesome/fontawesome-svg-core";
import { fontVars } from "../fonts";
import { CartProvider } from "@/lib/cart-context";
import AdminGate from "@/components/admin/AdminGate";
import { getSettings } from "@/lib/settings";
import { themeToCssVars } from "@/lib/theme";

config.autoAddCss = false;

// Mise en page racine de l'admin (depuis le passage multilingue du 16/12/2026, la vitrine a sa
// propre racine dans app/(site)/[lang]/ pour porter la bonne langue sur <html>).
export const metadata = {
  title: "Admin WildTrail",
  robots: { index: false, follow: false },
  icons: { icon: [{ url: "/favicon.ico", sizes: "48x48" }, { url: "/icon.svg", type: "image/svg+xml" }] },
};

export const viewport = { width: "device-width", initialScale: 1 };

export default async function AdminRootLayout({ children }) {
  const theme = await getSettings("themeV2");
  return (
    <html lang="fr">
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeToCssVars(theme) }} />
      </head>
      <body className={fontVars}>
        <CartProvider>
          <AdminGate>{children}</AdminGate>
        </CartProvider>
      </body>
    </html>
  );
}
