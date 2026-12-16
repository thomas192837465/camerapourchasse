// Langue de la requête en cours, côté serveur. La mise en page [lang] l'enregistre au début du
// rendu (setLang) ; les composants serveur et la couche de données (produits, catégories,
// réglages) la lisent ensuite sans qu'on ait à la passer de composant en composant.
// En dehors d'une page (API, webhooks, e-mails, admin), elle vaut "fr" : commandes et e-mails
// restent en français.
import { cache } from "react";
import { DEFAULT_LANG, isLang, formatPriceIn, localizePath } from "./config";
import en_ui from "../../i18n/en/ui.json";
import de_ui from "../../i18n/de/ui.json";
import es_ui from "../../i18n/es/ui.json";
import it_ui from "../../i18n/it/ui.json";
import pt_ui from "../../i18n/pt/ui.json";
import da_ui from "../../i18n/da/ui.json";
import en_c from "../../i18n/en/content.json";
import de_c from "../../i18n/de/content.json";
import es_c from "../../i18n/es/content.json";
import it_c from "../../i18n/it/content.json";
import pt_c from "../../i18n/pt/content.json";
import da_c from "../../i18n/da/content.json";
import en_b from "../../i18n/en/blog.json";
import de_b from "../../i18n/de/blog.json";
import es_b from "../../i18n/es/blog.json";
import it_b from "../../i18n/it/blog.json";
import pt_b from "../../i18n/pt/blog.json";
import da_b from "../../i18n/da/blog.json";

const UI = { en: en_ui, de: de_ui, es: es_ui, it: it_ui, pt: pt_ui, da: da_ui };
const CONTENT = { en: en_c, de: de_c, es: es_c, it: it_c, pt: pt_c, da: da_c };
const BLOG = { en: en_b, de: de_b, es: es_b, it: it_b, pt: pt_b, da: da_b };

const store = cache(() => ({ lang: DEFAULT_LANG }));

export function setLang(lang) {
  if (isLang(lang)) store().lang = lang;
}

export function getLang() {
  try {
    return store().lang;
  } catch {
    return DEFAULT_LANG;
  }
}

export function getUiDict(lang = getLang()) {
  return UI[lang] || {};
}

export function getContentDict(lang = getLang()) {
  return CONTENT[lang] || {};
}

/** Articles de blog traduits : { posts: { <id>: {...} } }. */
export function getBlogDict(lang = getLang()) {
  return BLOG[lang] || {};
}

export function fill(text, vars) {
  if (!vars) return text;
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

/** Traduit un texte d'interface écrit en français dans le code. Sans traduction : le français. */
export function t(fr, vars) {
  const lang = getLang();
  const out = lang === DEFAULT_LANG ? fr : UI[lang]?.[fr] || fr;
  return fill(out, vars);
}

/** Lien interne (adresse française) → adresse dans la langue de la page. */
export function lp(href) {
  return localizePath(getLang(), href);
}

export function price(value) {
  return formatPriceIn(getLang(), value);
}
