"use client";

import { useState } from "react";
import ProductGrid from "./ProductGrid";
import { useT } from "@/lib/i18n/client";

const PAGE_SIZE = 12;

// Grille de résultats, 12 produits par page puis « Voir plus » (le tri et les filtres vivent dans
// FilterableResults, qui remonte ce composant à chaque changement pour revenir en haut de liste).
export default function ResultsView({ products }) {
  const t = useT();
  const [shown, setShown] = useState(PAGE_SIZE);
  const list = products.slice(0, shown);

  if (!products.length) {
    return <p className="shop-empty">{t("Aucun produit ne correspond à cette sélection.")}</p>;
  }

  return (
    <section>
      <ProductGrid products={list} className="cols-4" />
      {products.length > shown ? (
        <div className="shop-more">
          <p>
            {t("{shown} sur {total} produits", { shown, total: products.length })}
          </p>
          <button type="button" className="btn btn-outline" onClick={() => setShown(shown + PAGE_SIZE)}>
            {t("Voir plus de produits")}
          </button>
        </div>
      ) : null}
    </section>
  );
}
