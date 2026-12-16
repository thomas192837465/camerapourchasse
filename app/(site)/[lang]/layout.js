import "../../globals.css";
import "@fortawesome/fontawesome-svg-core/styles.css";
import { config } from "@fortawesome/fontawesome-svg-core";
import { notFound } from "next/navigation";
import { fontVars } from "../../fonts";
import { themeToCssVars } from "@/lib/theme";
import { CartProvider } from "@/lib/cart-context";
import GoogleTag from "@/components/GoogleTag";
import ConsentBanner from "@/components/ConsentBanner";
import { getSettings, getSiteCategories, buildCategoryTree, descendantSlugs, getPublishedProducts } from "@/lib/i18n/data";
import { setLang, getUiDict, t } from "@/lib/i18n/server";
import { LANGS, LANG_INFO, isLang } from "@/lib/i18n/config";
import { LangProvider } from "@/lib/i18n/client";
import { getRecentPosts } from "@/lib/posts";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import BlogTeaser from "@/components/BlogTeaser";
import CartDrawer from "@/components/CartDrawer";
import PromoPopup from "@/components/PromoPopup";
import ClarityTag from "@/components/ClarityTag";

config.autoAddCss = false;

export const revalidate = 60;

// Les 7 langues sont connues d'avance ; toute autre valeur de [lang] est une 404 (voir isLang).
// Chaque page appelle aussi setLang : lors d'une navigation, Next.js peut ne rendre que la page
// sans repasser par cette mise en page.
export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

// Sans cette balise, certains navigateurs mobiles (surtout Android) supposent une largeur de bureau
// par défaut et zooment la page pour compenser.
export const viewport = {
  width: "device-width",
  initialScale: 1,
};


export async function generateMetadata({ params }) {
  const { lang } = await params;
  setLang(lang);
  const seo = await getSettings("seo");
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://www.wildtrail.fr"),
    title: {
      default: seo.siteTitle,
      template: seo.titleTemplate,
    },
    description: seo.defaultMetaDescription,
    // Favicon WildTrail (16/12/2026) : « W » au pochoir (Big Shoulders Stencil), sable sur vert foncé, fichiers statiques dans public/.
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
      locale: LANG_INFO[lang]?.og || "fr_FR",
      type: "website",
    },
  };
}


export default async function SiteLayout({ children, params }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  setLang(lang);
  const theme = await getSettings("themeV2");
  const [content, navigation, categories, recentPosts, allProducts] = await Promise.all([
    getSettings("content"),
    getSettings("navigation"),
    getSiteCategories(),
    getRecentPosts(3),
    getPublishedProducts().catch(() => []),
  ]);
  // Une catégorie déjà présente comme lien du menu (ex : Accessoires) n'est pas répétée dans le
  // menu déroulant "Nos caméras".
  const linkedPaths = new Set(
    (navigation.items || []).flatMap((item) => [item.href, ...(item.children || []).map((c) => c.href)]).filter(Boolean)
  );
  // Pour le méga-menu : champs légers + une photo produit par catégorie (première photo trouvée
  // dans la catégorie ou ses sous-catégories). Le contenu SEO (blocks) ne part pas au navigateur.
  const usedCovers = new Set();
  const coverOf = (c) => {
    const scope = new Set([c.slug, ...descendantSlugs(c, categories)]);
    const withImg = allProducts.filter((x) => x.images?.some((i) => i.url));
    const direct = withImg.filter((x) => scope.has(x.categoryId));
    const extra = withImg.filter((x) => (x.extraCategoryIds || []).some((id) => scope.has(id)));
    const pick = [...direct, ...extra].map((x) => x.images.find((i) => i.url).url);
    const url = pick.find((u) => !usedCovers.has(u)) || pick[0] || "";
    if (url) usedCovers.add(url);
    return url;
  };
  const navCategories = categories
    .filter((c) => c.showInNav !== false && !linkedPaths.has(`/produits/${c.slug}`))
    .map(({ blocks, seo, description, ...c }) => ({ ...c, cover: coverOf(c) }));

  // Les composants interactifs (header, footer, panier, popup) ne reçoivent que les champs dont
  // ils ont besoin : envoyer tout le contenu de l'accueil au navigateur alourdissait chaque page.
  const shellContent = {
    logoImage: content.logoImage,
    logoImageLight: content.logoImageLight,
    logoLine1: content.logoLine1,
    logoLine2: content.logoLine2,
    announcementText: content.announcementText,
    menuGroups: content.menuGroups,
    footerColumns: content.footerColumns,
    footerDescription: content.footerDescription,
    newsletterTitle: content.newsletterTitle,
    cartBannerText: content.cartBannerText,
    freeShippingThreshold: content.freeShippingThreshold,
    promoPopupEnabled: content.promoPopupEnabled,
    promoCodeValue: content.promoCodeValue,
    paymentMethods: content.paymentMethods,
    qtyTiers: content.qtyTiersEnabled !== false ? content.qtyTiers : [],
  };

  return (
    <html lang={LANG_INFO[lang].hreflang} data-scroll-behavior="smooth">
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeToCssVars(theme) }} />
      </head>
      <body className={fontVars}>
        <LangProvider lang={lang} dict={getUiDict(lang)}>
        <CartProvider>
      <Header
        content={shellContent}
        categories={buildCategoryTree(navCategories)}
        navItems={navigation.items}
        productsLabel={navigation.productsLabel || t("Nos caméras")}
        productsAllLabel={navigation.productsAllLabel || t("Toutes les caméras")}
        productsDropdown={navigation.productsDropdown === true}
      />
      {children}
      {/* Le blog n'existe qu'en français */}
      {lang === "fr" && <BlogTeaser posts={recentPosts} />}
      <Footer content={shellContent} />
      <CartDrawer content={shellContent} productNames={lang === "fr" ? null : Object.fromEntries(allProducts.map((p) => [p.id, p.name]))} />
      <PromoPopup content={shellContent} />
      <ClarityTag />
        </CartProvider>
        <GoogleTag />
        <ConsentBanner />
        </LangProvider>
      </body>
    </html>
  );
}
