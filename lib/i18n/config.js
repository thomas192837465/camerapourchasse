// Langues du site (16/12/2026). Le français reste à la racine (aucune adresse existante ne change) ;
// chaque autre langue vit sous son préfixe (/de, /en…), avec des adresses traduites.
// Les fichiers de traduction sont dans i18n/<langue>/ ; les slugs traduits dans i18n/slugs.json.
import SLUGS from "../../i18n/slugs.json";
import POST_SLUGS from "../../i18n/post-slugs.json";

export const DEFAULT_LANG = "fr";
export const LANGS = ["fr", "en", "de", "es", "it", "pt", "da"];
export const OTHER_LANGS = LANGS.filter((l) => l !== DEFAULT_LANG);

export const LANG_INFO = {
  fr: { name: "Français", short: "FR", hreflang: "fr", og: "fr_FR", intl: "fr-FR", stripe: "fr" },
  en: { name: "English", short: "EN", hreflang: "en", og: "en_GB", intl: "en-IE", stripe: "en" },
  de: { name: "Deutsch", short: "DE", hreflang: "de", og: "de_DE", intl: "de-DE", stripe: "de" },
  es: { name: "Español", short: "ES", hreflang: "es", og: "es_ES", intl: "es-ES", stripe: "es" },
  it: { name: "Italiano", short: "IT", hreflang: "it", og: "it_IT", intl: "it-IT", stripe: "it" },
  pt: { name: "Português", short: "PT", hreflang: "pt", og: "pt_PT", intl: "pt-PT", stripe: "pt" },
  da: { name: "Dansk", short: "DA", hreflang: "da", og: "da_DK", intl: "da-DK", stripe: "da" },
};

// Premier segment des adresses, traduit. La clé est le nom du dossier dans app/(site)/[lang]/.
export const SEGMENTS = {
  produits: { en: "products", de: "produkte", es: "productos", it: "prodotti", pt: "produtos", da: "produkter" },
  contact: { en: "contact", de: "kontakt", es: "contacto", it: "contatti", pt: "contacto", da: "kontakt" },
  livraison: { en: "shipping", de: "versand", es: "envios", it: "spedizioni", pt: "envios", da: "levering" },
  "notre-histoire": { en: "our-story", de: "ueber-uns", es: "nuestra-historia", it: "la-nostra-storia", pt: "a-nossa-historia", da: "om-os" },
  "mentions-legales": { en: "legal-notice", de: "impressum", es: "aviso-legal", it: "note-legali", pt: "aviso-legal", da: "juridisk-information" },
  cgv: { en: "terms-of-sale", de: "agb", es: "condiciones-de-venta", it: "condizioni-di-vendita", pt: "termos-e-condicoes", da: "handelsbetingelser" },
  panier: { en: "cart", de: "warenkorb", es: "carrito", it: "carrello", pt: "carrinho", da: "kurv" },
  commande: { en: "checkout", de: "kasse", es: "pago", it: "cassa", pt: "finalizar-compra", da: "kassen" },
  compte: { en: "account", de: "konto", es: "cuenta", it: "account", pt: "conta", da: "konto" },
  blog: { en: "blog", de: "ratgeber", es: "blog", it: "blog", pt: "blog", da: "blog" },
  suivi: { en: "tracking", de: "sendungsverfolgung", es: "seguimiento", it: "tracciamento", pt: "seguimento", da: "sporing" },
};

// Segments qui n'existeraient qu'en français (aucun depuis la traduction du blog, 16/12/2026).
export const FR_ONLY_SEGMENTS = new Set([]);

export const isLang = (l) => LANGS.includes(l);

const reverseSegments = Object.fromEntries(
  OTHER_LANGS.map((l) => [l, Object.fromEntries(Object.entries(SEGMENTS).map(([fr, t]) => [t[l], fr]))])
);
const reverseSlugs = Object.fromEntries(
  OTHER_LANGS.map((l) => [l, Object.fromEntries(Object.entries(SLUGS[l] || {}).map(([fr, t]) => [t, fr]))])
);
const reversePostSlugs = Object.fromEntries(
  OTHER_LANGS.map((l) => [l, Object.fromEntries(Object.entries(POST_SLUGS[l] || {}).map(([fr, t]) => [t, fr]))])
);

/** Slug traduit d'un article de blog (slug français en entrée). */
export function localizePostSlug(lang, slug) {
  if (lang === DEFAULT_LANG) return slug;
  return POST_SLUGS[lang]?.[slug] || slug;
}

/** Slug traduit d'un produit ou d'une catégorie (slug français en entrée ; lui-même s'il n'est pas traduit). */
export function localizeSlug(lang, slug) {
  if (lang === DEFAULT_LANG) return slug;
  return SLUGS[lang]?.[slug] || slug;
}

/** Adresse française interne ("/produits/rangers?x=1#a") → adresse publique dans la langue. */
export function localizePath(lang, href) {
  if (!href || typeof href !== "string" || !href.startsWith("/") || href.startsWith("//")) return href;
  if (lang === DEFAULT_LANG || !isLang(lang)) return href;
  const m = href.match(/^([^?#]*)(.*)$/);
  const parts = m[1].split("/").filter(Boolean);
  if (parts[0] && (FR_ONLY_SEGMENTS.has(parts[0]) || parts[0] === "admin" || parts[0] === "api")) return href;
  if (parts[0] && SEGMENTS[parts[0]]) {
    const first = parts[0];
    parts[0] = SEGMENTS[first][lang];
    if (first === "produits") for (let i = 1; i < parts.length; i++) parts[i] = localizeSlug(lang, parts[i]);
    if (first === "blog" && parts[1]) parts[1] = localizePostSlug(lang, parts[1]);
  }
  return `/${lang}${parts.length ? "/" + parts.join("/") : ""}${m[2]}`;
}

/** Inverse : chemin public sans le préfixe de langue → chemin français interne. */
export function unlocalizeParts(lang, parts) {
  if (lang === DEFAULT_LANG || !parts.length) return parts;
  const out = [...parts];
  const fr = reverseSegments[lang]?.[out[0]];
  if (fr) out[0] = fr;
  if (out[0] === "produits") for (let i = 1; i < out.length; i++) out[i] = reverseSlugs[lang]?.[out[i]] || out[i];
  if (out[0] === "blog" && out[1]) out[1] = reversePostSlugs[lang]?.[out[1]] || out[1];
  return out;
}

/** Les adresses d'une même page dans toutes les langues (pour hreflang et le sitemap). */
// `langs` : langues où la page existe vraiment (ex. article pas encore traduit partout).
export function alternatesFor(frPath, base = "", langs = LANGS) {
  const first = (frPath || "").split("/").filter(Boolean)[0];
  if (first && FR_ONLY_SEGMENTS.has(first)) return { fr: `${base}${frPath}`, "x-default": `${base}${frPath}` };
  const languages = {};
  for (const l of LANGS) if (langs.includes(l)) languages[LANG_INFO[l].hreflang] = `${base}${localizePath(l, frPath) || "/"}`;
  // Visiteur d'une autre langue (néerlandais, suédois…) : la version anglaise, sinon la française.
  const def = langs.includes("en") ? "en" : DEFAULT_LANG;
  languages["x-default"] = `${base}${localizePath(def, frPath || "/")}`;
  return languages;
}

/** Prix au format de la langue : 74,99 € (fr, de, es…) ou €74.99 (en). */
export function formatPriceIn(lang, value) {
  const n = Number(value) || 0;
  try {
    return new Intl.NumberFormat(LANG_INFO[lang]?.intl || "fr-FR", { style: "currency", currency: "EUR" })
      .format(n)
      .replace(/ /g, " ");
  } catch {
    return `${n.toFixed(2).replace(".", ",")} €`;
  }
}
