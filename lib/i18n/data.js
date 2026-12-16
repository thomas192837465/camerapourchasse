// Accès aux données de la vitrine, traduites dans la langue de la page en cours.
// Les pages et composants serveur de la vitrine importent d'ici plutôt que de lib/products,
// lib/categories, lib/settings : mêmes fonctions, mais les textes (nom, description, FAQ,
// contenus de catégorie, menus…) sont remplacés par leur traduction de i18n/<langue>/content.json
// quand elle existe. Slugs, identifiants, prix et photos ne changent jamais : les adresses sont
// traduites à part (lib/i18n/config.js), et les commandes restent en français.
import * as products from "../products";
import * as categories from "../categories";
import * as settings from "../settings";
import { getProductContent as rawProductContent } from "../productContent";
import * as posts from "../posts";
import { getLang, getContentDict, getBlogDict } from "./server";

export * from "../categories";
export * from "../products";
export * from "../posts";
export { saveSettings } from "../settings";

/** Fusion profonde : les chaînes traduites remplacent l'original, null / absent = on garde. */
export function overlay(base, tr) {
  if (tr === undefined || tr === null) return base;
  if (typeof tr === "string") return typeof base === "string" || base === undefined || base === null ? tr : base;
  if (Array.isArray(tr)) {
    if (!Array.isArray(base)) return base;
    return base.map((item, i) => overlay(item, tr[i]));
  }
  if (typeof tr === "object") {
    if (!base || typeof base !== "object" || Array.isArray(base)) return base;
    const out = { ...base };
    for (const [k, v] of Object.entries(tr)) {
      if (k in base) out[k] = overlay(base[k], v);
      else if (v !== null) out[k] = v;
    }
    return out;
  }
  return base;
}

function trProduct(p) {
  if (!p || getLang() === "fr") return p;
  const tr = getContentDict().products?.[p.id];
  if (!tr) return p;
  const { content, ...rest } = tr;
  const out = overlay(p, rest);
  if (content && p.content) out.content = overlay(p.content, content);
  // Les icônes des atouts sont choisies d'après le texte français (components/FeatureIcon.js).
  out._frFeatures = p.features;
  return out;
}
const trProducts = (list) => (Array.isArray(list) ? list.map(trProduct) : list);

function trCategory(c) {
  if (!c || getLang() === "fr") return c;
  const tr = getContentDict().categories?.[c.slug];
  return tr ? overlay(c, tr) : c;
}
const trCategories = (list) => (Array.isArray(list) ? list.map(trCategory) : list);

export async function getPublishedProducts(...a) {
  return trProducts(await products.getPublishedProducts(...a));
}
export async function getProductBySlug(...a) {
  return trProduct(await products.getProductBySlug(...a));
}
export async function getProductById(...a) {
  return trProduct(await products.getProductById(...a));
}
export async function getRelatedProducts(...a) {
  return trProducts(await products.getRelatedProducts(...a));
}
export async function getBundledVariant(...a) {
  const v = await products.getBundledVariant(...a);
  return v && v.product ? { ...v, product: trProduct(v.product) } : v;
}
export async function getProductsBySlugs(...a) {
  return trProducts(await products.getProductsBySlugs(...a));
}

export async function getCategories(...a) {
  return trCategories(await categories.getCategories(...a));
}
export async function getSiteCategories(...a) {
  return trCategories(await categories.getSiteCategories(...a));
}
export async function getCategoryBySlug(...a) {
  return trCategory(await categories.getCategoryBySlug(...a));
}

export async function getSettings(key) {
  const value = await settings.getSettings(key);
  if (getLang() === "fr") return value;
  const tr = getContentDict().settings?.[key];
  return tr ? overlay(value, tr) : value;
}

export function getProductContent(product) {
  const base = rawProductContent(product);
  if (!base || getLang() === "fr") return base;
  const tr = getContentDict().products?.[product.id]?.content;
  return tr ? { ...overlay(base, tr), _frUses: base.uses } : base;
}

// Blog : titre, extrait, SEO, image de couverture (alt) et blocs traduits ; la catégorie reste en
// français (elle sert au filtrage) et se traduit à l'affichage.
function trPost(p) {
  if (!p || getLang() === "fr") return p;
  const tr = getBlogDict().posts?.[p.id];
  return tr ? overlay(p, tr) : p;
}
const trPosts = (list) => (Array.isArray(list) ? list.map(trPost) : list);

export async function getPublishedPosts(...a) {
  return trPosts(await posts.getPublishedPosts(...a));
}
export async function getRecentPosts(...a) {
  return trPosts(await posts.getRecentPosts(...a));
}
export async function getPostBySlug(...a) {
  return trPost(await posts.getPostBySlug(...a));
}
export async function getPostById(...a) {
  return trPost(await posts.getPostById(...a));
}

/** Un article a-t-il sa traduction dans cette langue ? (sitemap, hreflang) */
export function isPostTranslated(lang, id) {
  return lang === "fr" || Boolean(getBlogDict(lang).posts?.[id]);
}
