import { getPublishedProducts } from "@/lib/products";
import { getSiteCategories } from "@/lib/categories";
import { getPublishedPosts } from "@/lib/posts";
import { productPath } from "@/lib/productUrl";
import { LANGS, LANG_INFO, localizePath } from "@/lib/i18n/config";
import { getContentDict, getBlogDict } from "@/lib/i18n/server";

// Sans ça, Next.js peut figer ce sitemap au moment du build sur Vercel : les produits/articles
// ajoutés ensuite depuis l'admin (sans nouveau déploiement) n'y apparaîtraient jamais.
// Régénéré au maximum toutes les heures, largement suffisant pour un sitemap.
export const revalidate = 3600;

// Multilingue (16/12/2026) : chaque page existe en 7 langues ; chaque adresse est listée avec
// ses équivalents (balises xhtml:link hreflang), comme Google le recommande. Un produit ou une
// catégorie ou un article ajouté depuis l'admin et pas encore traduit n'est listé qu'en français.
export default async function sitemap() {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const [products, categories, posts] = await Promise.all([
    getPublishedProducts({}),
    getSiteCategories(),
    getPublishedPosts(),
  ]);

  const entries = [];
  const addAll = (frPath, lastModified, langs = LANGS) => {
    const languages = {};
    for (const l of langs) languages[LANG_INFO[l].hreflang] = `${base}${localizePath(l, frPath)}`;
    if (langs.length > 1) languages["x-default"] = `${base}${localizePath(langs.includes("en") ? "en" : "fr", frPath)}`;
    for (const l of langs) {
      entries.push({
        url: `${base}${localizePath(l, frPath)}`,
        lastModified,
        ...(langs.length > 1 ? { alternates: { languages } } : {}),
      });
    }
  };
  const translated = (kind, key) => LANGS.filter((l) => l === "fr" || getContentDict(l)?.[kind]?.[key]);

  for (const path of ["/", "/produits", "/contact", "/livraison", "/notre-histoire", "/mentions-legales", "/cgv"]) {
    addAll(path, new Date());
  }
  for (const c of categories) addAll(`/produits/${c.slug}`, new Date(), translated("categories", c.slug));
  for (const p of products) {
    const lastModified = p.updatedAt ? new Date(p.updatedAt.seconds ? p.updatedAt.seconds * 1000 : p.updatedAt) : new Date();
    addAll(productPath(p), lastModified, translated("products", p.id));
  }
  addAll("/blog", new Date());
  for (const p of posts) {
    const langs = LANGS.filter((l) => l === "fr" || getBlogDict(l)?.posts?.[p.id]);
    addAll(`/blog/${p.slug}`, p.updatedAt ? new Date(p.updatedAt) : new Date(), langs);
  }
  return entries;
}
