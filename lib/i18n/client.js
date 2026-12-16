"use client";
// Langue côté navigateur : fournie par la mise en page [lang] (LangProvider), lue par les
// composants interactifs avec useT() / useLang(). Le dictionnaire reçu ne contient que la langue
// de la page.
import { createContext, useCallback, useContext, useMemo } from "react";
import { DEFAULT_LANG, localizePath, formatPriceIn } from "./config";

const LangContext = createContext({ lang: DEFAULT_LANG, dict: {} });

export function LangProvider({ lang, dict, children }) {
  const value = useMemo(() => ({ lang: lang || DEFAULT_LANG, dict: dict || {} }), [lang, dict]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext).lang;
}

function fill(text, vars) {
  if (!vars) return text;
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

/** const t = useT(); t("Ajouter au panier") → traduction de la page (sinon le français). */
export function useT() {
  const { lang, dict } = useContext(LangContext);
  return useCallback((fr, vars) => fill(lang === DEFAULT_LANG ? fr : dict[fr] || fr, vars), [lang, dict]);
}

/** const lp = useLocalePath(); lp("/produits/rangers") → "/de/produkte/…" */
export function useLocalePath() {
  const lang = useLang();
  return useCallback((href) => localizePath(lang, href), [lang]);
}

/** const price = usePrice(); price(74.99) → "74,99 €" / "€74.99" */
export function usePrice() {
  const lang = useLang();
  return useCallback((v) => formatPriceIn(lang, v), [lang]);
}
