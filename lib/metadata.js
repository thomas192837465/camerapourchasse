import { getLang } from "./i18n/server";
import { localizePath, alternatesFor, LANG_INFO, LANGS, DEFAULT_LANG } from "./i18n/config";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.wildtrail.fr";

/**
 * Construit alternates.canonical + un openGraph complet (url, locale, type inclus) pour une page.
 * Next.js remplace entièrement l'objet openGraph hérité du layout racine dès qu'un segment enfant
 * en déclare un (fusion "shallow" par clé, pas récursive — voir
 * node_modules/next/dist/docs/01-app/03-api-reference/04-functions/generate-metadata.md,
 * section "Merging"), donc chaque page doit redéclarer ces champs plutôt que compter sur l'héritage.
 *
 * title/description ne sont ajoutés que s'ils sont fournis, pour ne jamais écraser silencieusement
 * le titre par défaut du layout racine avec une valeur vide.
 */
// `path` est toujours l'adresse française ("/produits/rangers") : l'adresse canonique est celle de
// la langue de la page, et hreflang liste les 7 versions (+ x-default) — voir lib/i18n/config.js.
// `langs` : à passer quand la page n'existe pas dans toutes les langues (article non traduit) ;
// une version non traduite renvoie alors sa canonique vers la version française.
export function pageMetadata(path, { title, description, images, type = "website", langs } = {}) {
  const lang = getLang();
  const available = langs || LANGS;
  const localized = localizePath(available.includes(lang) ? lang : DEFAULT_LANG, path) || "/";
  const meta = {
    alternates: { canonical: localized, languages: alternatesFor(path, SITE_URL, available) },
    openGraph: {
      url: `${SITE_URL}${localized}`,
      locale: LANG_INFO[lang]?.og || "fr_FR",
      type,
    },
  };
  if (title) {
    meta.title = title;
    meta.openGraph.title = title;
  }
  if (description) {
    meta.description = description;
    meta.openGraph.description = description;
  }
  if (images && images.length) {
    meta.openGraph.images = images;
    meta.twitter = { card: "summary_large_image", images: [images[0]] };
  }
  return meta;
}
