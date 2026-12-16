"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "@/components/LocaleLink";
import ResultsView from "./ResultsView";
import { productCategoryIds } from "@/lib/productUrl";
import { useT, useLocalePath } from "@/lib/i18n/client";

// Tranches de prix proposées ; seules celles qui contiennent au moins un produit s'affichent.
// i18n-keys
const PRICE_RANGES = [
  { key: "lt30", label: "Moins de 30 €", min: 0, max: 30 },
  { key: "30-60", label: "30 à 60 €", min: 30, max: 60 },
  { key: "60-100", label: "60 à 100 €", min: 60, max: 100 },
  { key: "gt100", label: "Plus de 100 €", min: 100, max: Infinity },
];

// i18n-keys
const SORTS = [
  { key: "", label: "Pertinence" },
  { key: "price-asc", label: "Prix croissant" },
  { key: "price-desc", label: "Prix décroissant" },
  { key: "rating", label: "Mieux notés" },
];

const inRange = (p, r) => typeof p.price !== "number" || (p.price >= r.min && p.price < r.max);

/**
 * Barre de tri au-dessus de la grille (remplace l'ancienne colonne de filtres).
 * Tous les produits de la page sont déjà chargés : familles, prix et tri se règlent dans le
 * navigateur, instantanément. Sur le catalogue, la famille choisie est reportée dans l'adresse.
 */
export default function FilterableResults({ subLinks = [], categories = [], scopes = {}, allLabel, products, lockedCategory, initialCategories = [], initialMaxPrice }) {
  const t = useT();
  const lp = useLocalePath();
  const [selected, setSelected] = useState(lockedCategory ? null : initialCategories[0] || null);
  const [range, setRange] = useState(() => {
    if (!Number.isFinite(initialMaxPrice)) return "";
    return PRICE_RANGES.find((r) => r.max >= initialMaxPrice)?.key || "";
  });
  const [sort, setSort] = useState("");

  function pickCategory(slug) {
    setSelected(slug);
    if (lockedCategory) return;
    const params = new URLSearchParams(window.location.search);
    if (slug) params.set("categorie", slug);
    else params.delete("categorie");
    params.delete("max");
    const qs = params.toString();
    window.history.replaceState(null, "", `${lp("/produits")}${qs ? `?${qs}` : ""}`);
  }

  const inCategory = useMemo(() => {
    if (lockedCategory || !selected) return products;
    const wanted = new Set(scopes[selected] || [selected]);
    return products.filter((p) => productCategoryIds(p).some((c) => wanted.has(c)));
  }, [products, selected, lockedCategory, scopes]);

  const ranges = PRICE_RANGES.filter((r) => inCategory.some((p) => typeof p.price === "number" && inRange(p, r)));

  const visible = useMemo(() => {
    const r = PRICE_RANGES.find((x) => x.key === range);
    const list = r ? inCategory.filter((p) => inRange(p, r)) : [...inCategory];
    if (sort === "price-asc") list.sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
    if (sort === "price-desc") list.sort((a, b) => (b.price ?? 0) - (a.price ?? 0));
    if (sort === "rating") list.sort((a, b) => (b.rating?.average ?? 0) * (b.rating?.count ? 1 : 0) - (a.rating?.average ?? 0) * (a.rating?.count ? 1 : 0));
    return list;
  }, [inCategory, range, sort]);

  const [drawer, setDrawer] = useState(false);
  const activeCount = (selected ? 1 : 0) + (range ? 1 : 0);
  const families = lockedCategory ? [] : categories;

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e) => e.key === "Escape" && setDrawer(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [drawer]);

  function clearAll() {
    setRange("");
    if (!lockedCategory) pickCategory(null);
  }

  return (
    <div className="shop-results">
      <div className="shop-toolbar">
        <button type="button" className="shop-filter-btn" onClick={() => setDrawer(true)} aria-expanded={drawer}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
          </svg>
          {t("Filtrer")}
          {activeCount ? <span className="shop-filter-badge">{activeCount}</span> : null}
        </button>
        <div className="shop-toolbar-right">
          <span className="shop-count">
            {visible.length > 1 ? t("{n} produits", { n: visible.length }) : t("{n} produit", { n: visible.length })}
          </span>
          <label className="shop-sort">
            <span>{t("Trier par")}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {t(s.label)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className={`shop-drawer-overlay${drawer ? " is-open" : ""}`} onClick={() => setDrawer(false)} aria-hidden="true" />
      <aside className={`shop-drawer${drawer ? " is-open" : ""}`} aria-label={t("Filtres")} aria-hidden={!drawer}>
        <div className="shop-drawer-head">
          <p>{t("Filtrer")}</p>
          <button type="button" onClick={() => setDrawer(false)} aria-label={t("Fermer les filtres")}>
            ✕
          </button>
        </div>
        <div className="shop-drawer-body">
          {families.length > 1 ? (
            <fieldset className="shop-drawer-group">
              <legend>{t("Catégorie")}</legend>
              {[{ slug: null, name: allLabel || t("Tous les produits") }, ...families].map((c) => (
                <label key={c.slug || "all"} className="shop-option">
                  <input type="radio" name="shop-cat" checked={selected === c.slug} onChange={() => pickCategory(c.slug)} />
                  <span>{c.name}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
          {subLinks.length ? (
            <div className="shop-drawer-group">
              <p className="shop-drawer-legend">{t("Catégorie")}</p>
              {subLinks.map((c) => (
                <Link key={c.slug} href={`/produits/${c.slug}`} className="shop-option shop-option--link">
                  {c.name} <span aria-hidden="true">→</span>
                </Link>
              ))}
            </div>
          ) : null}
          {ranges.length > 1 ? (
            <fieldset className="shop-drawer-group">
              <legend>{t("Prix")}</legend>
              {[{ key: "", label: t("Tous les prix") }, ...ranges.map((x) => ({ ...x, label: t(x.label) }))].map((r) => (
                <label key={r.key || "all"} className="shop-option">
                  <input type="radio" name="shop-price" checked={range === r.key} onChange={() => setRange(r.key)} />
                  <span>{r.label}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
        </div>
        <div className="shop-drawer-foot">
          <button type="button" className="shop-drawer-clear" onClick={clearAll} disabled={!activeCount}>
            {t("Tout effacer")}
          </button>
          <button type="button" className="btn" onClick={() => setDrawer(false)}>
            {visible.length > 1 ? t("Voir {n} produits", { n: visible.length }) : t("Voir {n} produit", { n: visible.length })}
          </button>
        </div>
      </aside>

      <ResultsView key={`${selected}-${range}-${sort}`} products={visible} />
    </div>
  );
}
