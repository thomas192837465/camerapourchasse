"use client";

import { ChevronDownIcon } from "./Icons";
import { useT } from "@/lib/i18n/client";

/** Panneau de filtres (contrôlé) : l'état et le filtrage vivent dans FilterableResults, côté
 * navigateur, pour que cocher une case ou bouger le prix soit instantané (aucun aller-retour
 * serveur). */
export default function Filters({ categories, allLabel, allSelected, onShowAll, selectedCategories, onToggleCategory, maxPrice, priceCeil = 500, onMaxPrice }) {
  const t = useT();
  return (
    <aside className="filters">
      <h2>{t("Résultats")}</h2>

      <details className="filter-group" open>
        <summary>
          {t("Catégorie")} <ChevronDownIcon />
        </summary>
        <div className="filter-body">
          {allLabel ? (
            <label className="filter-checkbox">
              <input type="checkbox" checked={allSelected} onChange={onShowAll} />
              {allLabel}
            </label>
          ) : null}
          {categories.map((cat) => (
            <label className={`filter-checkbox${cat.level ? " filter-checkbox--sub" : ""}`} key={cat.id}>
              <input
                type="checkbox"
                checked={selectedCategories.includes(cat.slug)}
                onChange={() => onToggleCategory(cat.slug)}
              />
              {cat.name}
            </label>
          ))}
        </div>
      </details>

      <details className="filter-group" open>
        <summary>
          {t("Prix")} <ChevronDownIcon />
        </summary>
        <div className="filter-body">
          <div className="range-row">
            <input type="range" min="0" max={priceCeil} step="10" value={maxPrice} onChange={(e) => onMaxPrice(Number(e.target.value))} />
          </div>
          <div className="range-values">
            <span>0 €</span>
            <span>{maxPrice} €</span>
          </div>
        </div>
      </details>
    </aside>
  );
}
