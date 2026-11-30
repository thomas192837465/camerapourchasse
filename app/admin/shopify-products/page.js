"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { shopifyGidToDocId, getAllShopifyProductContent } from "@/lib/shopifyContent";
import { getCatalogProducts } from "@/lib/catalog";

export default function AdminShopifyProductsPage() {
  const [products, setProducts] = useState([]);
  const [content, setContent] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      getCatalogProducts(),
      getAllShopifyProductContent(),
    ])
      .then(([list, contentMap]) => {
        setProducts(list);
        setContent(contentMap);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <div className="admin-header">
        <div>
          <h1>Fiches produits</h1>
          <p>
            {loading ? "Chargement…" : `${products.length} produit(s)`} — clique sur un produit
            pour modifier son nom, son prix, ses photos, la FAQ et le SEO.
          </p>
        </div>
      </div>

      {error ? (
        <div className="banner error">
          Impossible de charger les produits : {error}
        </div>
      ) : null}

      <div className="admin-card">
        {products.length ? (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Produit</th>
                <th>Prix</th>
                <th>Disponibilité</th>
                <th>Contenu du site</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const docId = shopifyGidToDocId(p.id);
                const enriched = Boolean(content[docId]?.images?.length);
                return (
                  <tr key={p.id}>
                    <td>{p.title}</td>
                    <td>
                      €{Number(p.priceRange.minVariantPrice.amount).toFixed(2).replace(".", ",")}
                    </td>
                    <td>
                      <span className={`status-pill ${p.availableForSale ? "" : "draft"}`}>
                        {p.availableForSale ? "En stock" : "Indisponible"}
                      </span>
                    </td>
                    <td>
                      <span className={`status-pill ${enriched ? "" : "draft"}`}>
                        {enriched ? "Complété" : "À compléter"}
                      </span>
                    </td>
                    <td className="row-actions">
                      <Link href={`/admin/shopify-products/${docId}`}>Modifier</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p style={{ color: "var(--ink-soft)" }}>
            {loading
              ? "Chargement…"
              : error
                ? null
                : "Aucun produit dans le catalogue."}
          </p>
        )}
      </div>
    </>
  );
}
