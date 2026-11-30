"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ShopifyContentForm from "@/components/admin/ShopifyContentForm";
import { getCategories } from "@/lib/categories";
import { getSettings } from "@/lib/settings";
import { getShopifyProductContent, saveShopifyProductContent } from "@/lib/shopifyContent";
import { getCatalogProductById } from "@/lib/catalog";

export default function EditShopifyProductPage() {
  const { id } = useParams();
  const [shopifyProduct, setShopifyProduct] = useState(null);
  const [content, setContent] = useState(null);
  const [categories, setCategories] = useState([]);
  const [general, setGeneral] = useState({ productImageWidth: 1200, productImageHeight: 1200 });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      getCatalogProductById(id),
      getShopifyProductContent(id),
      getCategories(),
      getSettings("general"),
    ])
      .then(([product, contentData, c, g]) => {
        setShopifyProduct(product);
        setContent(contentData);
        setCategories(c);
        setGeneral(g);
      })
      .catch((err) => setError(err.message))
      .finally(() => setReady(true));
  }, [id]);

  async function handleSubmit(data) {
    await saveShopifyProductContent(id, data);
  }

  if (!ready) return <p>Chargement…</p>;
  if (error) return <div className="banner error">Erreur : {error}</div>;
  if (!shopifyProduct) return <p>Produit introuvable dans le catalogue.</p>;

  return (
    <>
      <div className="admin-header">
        <div>
          <h1>Modifier « {content.shop.title} »</h1>
        </div>
      </div>
      <ShopifyContentForm
        shopifyProduct={shopifyProduct}
        initialContent={content}
        categories={categories}
        generalSettings={general}
        onSubmit={handleSubmit}
      />
    </>
  );
}
