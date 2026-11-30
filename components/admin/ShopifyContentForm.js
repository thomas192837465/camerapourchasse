"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ImageUploader from "./ImageUploader";
import SingleImageField from "./SingleImageField";
import ReviewsEditor from "./ReviewsEditor";
import ContentBlocksEditor from "./ContentBlocksEditor";
import PackConfigEditor from "./PackConfigEditor";
import { TrashIcon } from "@/components/Icons";
import { emptyShopifyContent, shopifyGidToDocId } from "@/lib/shopifyContent";
import { slugify, slugifyTyping } from "@/lib/products";

export default function ShopifyContentForm({ shopifyProduct, initialContent, categories, generalSettings, onSubmit }) {
  const router = useRouter();
  const [content, setContent] = useState(() => ({ ...emptyShopifyContent, ...initialContent }));
  // Slug en vigueur à l'ouverture : s'il change, l'ancien est gardé dans formerSlugs pour que
  // l'ancienne adresse de la fiche redirige vers la nouvelle (au lieu d'une erreur 404).
  const [savedSlug, setSavedSlug] = useState(() => initialContent?.customSlug || shopifyProduct.handle);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  function set(field, value) {
    setContent((c) => ({ ...c, [field]: value }));
  }

  function setShop(field, value) {
    setContent((c) => ({ ...c, shop: { ...c.shop, [field]: value } }));
  }

  function setVariant(index, field, value) {
    setContent((c) => ({
      ...c,
      shop: { ...c.shop, variants: c.shop.variants.map((v, i) => (i === index ? { ...v, [field]: value } : v)) },
    }));
  }

  function updateListItem(field, index, value) {
    setContent((c) => ({ ...c, [field]: c[field].map((item, i) => (i === index ? value : item)) }));
  }

  function addListItem(field, item) {
    setContent((c) => ({ ...c, [field]: [...c[field], item] }));
  }

  function removeListItem(field, index) {
    setContent((c) => ({ ...c, [field]: c[field].filter((_, i) => i !== index) }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!content.categoryId) {
      setError("Merci de choisir une catégorie.");
      return;
    }

    setSaving(true);
    try {
      const currentSlug = content.customSlug || shopifyProduct.handle;
      const formerSlugs = (content.formerSlugs || []).filter((s) => s && s !== currentSlug);
      if (savedSlug && savedSlug !== currentSlug && !formerSlugs.includes(savedSlug)) formerSlugs.push(savedSlug);
      const variants = content.shop.variants.map((v) => ({
        ...v,
        price: Math.round(Number(v.price) * 100) / 100,
        compareAtPrice: Math.round(Number(v.compareAtPrice || 0) * 100) / 100,
      }));
      if (!content.shop.title.trim()) throw new Error("Le nom du produit est obligatoire.");
      if (variants.some((v) => !(v.price >= 0.5))) throw new Error("Chaque prix doit être d'au moins 0,50 €.");
      const toSave = { ...content, formerSlugs, shop: { ...content.shop, variants } };
      await onSubmit(toSave);
      setContent(toSave);
      setSavedSlug(currentSlug);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err.message || "Échec de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="admin-card">
        <h2>Nom, description et prix</h2>
        <p className="form-hint" style={{ marginBottom: 10 }}>
          Ce sont les informations affichées sur le site et facturées au paiement.
        </p>
        <div className="form-grid">
          <div className="form-field full">
            <label>Nom du produit</label>
            <input required value={content.shop.title} onChange={(e) => setShop("title", e.target.value)} />
          </div>
          <div className="form-field full">
            <label>Description</label>
            <textarea rows={8} value={content.shop.description} onChange={(e) => setShop("description", e.target.value)} />
          </div>
        </div>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Version</th>
              <th>Prix (€)</th>
              <th>Prix barré (€)</th>
              <th>En vente</th>
            </tr>
          </thead>
          <tbody>
            {content.shop.variants.map((v, i) => (
              <tr key={v.id}>
                <td>{v.title === "Default Title" ? "Version unique" : v.title}</td>
                <td>
                  <input type="number" required min="0.5" step="0.01" value={v.price} onChange={(e) => setVariant(i, "price", e.target.value)} />
                </td>
                <td>
                  <input type="number" min="0" step="0.01" value={v.compareAtPrice || ""} onChange={(e) => setVariant(i, "compareAtPrice", e.target.value)} />
                </td>
                <td>
                  <input type="checkbox" aria-label={`En vente : ${v.title}`} checked={v.availableForSale !== false} onChange={(e) => setVariant(i, "availableForSale", e.target.checked)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="form-hint">Le prix barré ne s&apos;affiche que s&apos;il est supérieur au prix.</p>
      </div>

      <div className="admin-card">
        <h2>Informations du site</h2>
        <div className="form-grid">
          <div className="form-field">
            <label>Catégorie principale</label>
            <select required value={content.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
              <option value="">— Choisir —</option>
              <option value="aucune">Aucune (visible seulement dans « Nos caméras »)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}{c.visible === false ? " (masquée)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field full">
            <label>Aussi visible dans</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px" }}>
              {categories
                .filter((c) => c.slug !== content.categoryId)
                .map((c) => (
                  <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 400 }}>
                    <input
                      type="checkbox"
                      checked={(content.extraCategoryIds || []).includes(c.slug)}
                      onChange={(e) =>
                        set(
                          "extraCategoryIds",
                          e.target.checked
                            ? [...(content.extraCategoryIds || []), c.slug]
                            : (content.extraCategoryIds || []).filter((s) => s !== c.slug)
                        )
                      }
                    />
                    {c.name}{c.visible === false ? " (masquée)" : ""}
                  </label>
                ))}
            </div>
            <span className="form-hint">
              Catégories secondaires : le produit y apparaît aussi (ex : une caméra solaire 4G dans « 4G » et
              « Solaire »). Son adresse et son fil d&apos;Ariane restent ceux de la catégorie principale.
            </span>
          </div>
          <div className="form-field" style={{ justifyContent: "center" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={content.isBestSeller}
                onChange={(e) => set("isBestSeller", e.target.checked)}
              />
              Mettre en avant ("Meilleures Ventes")
            </label>
          </div>
          <div className="form-field" style={{ justifyContent: "center" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input type="checkbox" checked={content.isPromo} onChange={(e) => set("isPromo", e.target.checked)} />
              En promotion (badge + toujours en tête sur /produits)
            </label>
            <span className="form-hint">
              Reste affiché en premier sur /produits même si un filtre catégorie/prix est actif — n'apparaît pas dans
              les pages dédiées à une seule catégorie.
            </span>
          </div>
          <div className="form-field full">
            <label>Slug (URL) — laisser vide pour garder celui d&apos;origine ("{shopifyProduct.handle}")</label>
            <input
              value={content.customSlug}
              placeholder={shopifyProduct.handle}
              onChange={(e) => set("customSlug", slugifyTyping(e.target.value))}
              onBlur={(e) => set("customSlug", slugify(e.target.value))}
            />
            <span className="form-hint">
              /produits/{content.customSlug || shopifyProduct.handle} — doit être unique parmi tous vos produits et
              catégories. L&apos;adresse avec le slug d&apos;origine redirige toujours ici.
            </span>
          </div>
        </div>
      </div>

      <div className="admin-card">
        <h2>Packs de quantité (1 / 2 / 3)</h2>
        <p className="form-hint" style={{ marginBottom: 10 }}>
          Les paliers et remises se règlent pour tout le site dans Réglages → Contenu → « Packs de quantité ».
        </p>
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="checkbox"
            checked={!content.hideQtyTiers}
            onChange={(e) => set("hideQtyTiers", !e.target.checked)}
          />
          Afficher les packs de quantité sur cette fiche
        </label>
      </div>

      <div className="admin-card">
        <h2>Pack avec un autre produit</h2>
        <p className="form-hint" style={{ marginBottom: 10 }}>
          Propose sur la fiche un produit en plus (case « Ajouter une carte SD ? ») ou un choix "Caméra seule" / "Pack", qui ajoute un second produit déjà publié sur le site
          (ex : une carte SD, potentiellement fournie par un fournisseur différent). Les deux produits sont ajoutés
          au panier comme deux lignes distinctes.
        </p>
        <PackConfigEditor
          value={content.pack}
          onChange={(pack) => set("pack", pack)}
          excludeProductId={shopifyGidToDocId(shopifyProduct.id)}
        />
      </div>

      <div className="admin-card">
        <h2>Photos du produit</h2>
        <p className="form-hint" style={{ marginBottom: 10 }}>
          Tes propres photos pour la fiche produit du site.
        </p>
        <ImageUploader
          images={content.images}
          onChange={(images) => set("images", images)}
          targetSize={{ width: generalSettings.productImageWidth, height: generalSettings.productImageHeight }}
        />
      </div>

      <div className="admin-card">
        <h2>Phrase d'accroche</h2>
        <p className="form-hint" style={{ marginBottom: 10 }}>
          Une ligne sous le nom du produit : le bénéfice principal (ex : « Recevez les photos de votre poste sur
          votre téléphone, même à 300 km. »).
        </p>
        <div className="form-field">
          <input value={content.headline || ""} onChange={(e) => set("headline", e.target.value)} />
        </div>
      </div>

      <div className="admin-card">
        <h2>Chiffres clés (bande « En chiffres »)</h2>
        <p className="form-hint" style={{ marginBottom: 10 }}>
          2 à 4 chiffres affichés en grand sous l'achat (ex : « 0,2 s » / « Déclenchement »). Laissé vide, les 4
          premières spécifications techniques sont utilisées.
        </p>
        {(content.keyStats || []).map((stat, i) => (
          <div className="repeatable-row" key={i}>
            <div className="form-field">
              <input
                placeholder="Valeur (ex : 25 m)"
                value={stat.value}
                onChange={(e) => updateListItem("keyStats", i, { ...stat, value: e.target.value })}
              />
            </div>
            <div className="form-field">
              <input
                placeholder="Libellé (ex : Portée de détection)"
                value={stat.label}
                onChange={(e) => updateListItem("keyStats", i, { ...stat, label: e.target.value })}
              />
            </div>
            <button type="button" className="icon-btn" onClick={() => removeListItem("keyStats", i)}>
              <TrashIcon />
            </button>
          </div>
        ))}
        <button type="button" className="add-row-btn" onClick={() => addListItem("keyStats", { value: "", label: "" })}>
          + Ajouter un chiffre clé
        </button>
      </div>

      <div className="admin-card">
        <h2>Dans la boîte</h2>
        {(content.inBox || []).map((item, i) => (
          <div className="repeatable-row" key={i}>
            <div className="form-field">
              <input
                placeholder="ex : 1 sangle de fixation"
                value={item}
                onChange={(e) => updateListItem("inBox", i, e.target.value)}
              />
            </div>
            <button type="button" className="icon-btn" onClick={() => removeListItem("inBox", i)}>
              <TrashIcon />
            </button>
          </div>
        ))}
        <button type="button" className="add-row-btn" onClick={() => addListItem("inBox", "")}>
          + Ajouter un élément
        </button>
      </div>

      <div className="admin-card">
        <h2>Caractéristiques (liste à puces avec ✓)</h2>
        {content.features.map((feature, i) => (
          <div className="repeatable-row" key={i}>
            <div className="form-field">
              <input value={feature} onChange={(e) => updateListItem("features", i, e.target.value)} />
            </div>
            <button type="button" className="icon-btn" onClick={() => removeListItem("features", i)}>
              <TrashIcon />
            </button>
          </div>
        ))}
        <button type="button" className="add-row-btn" onClick={() => addListItem("features", "")}>
          + Ajouter une caractéristique
        </button>
      </div>

      <div className="admin-card">
        <h2>Spécifications techniques</h2>
        {content.specs.map((spec, i) => (
          <div className="repeatable-row" key={i}>
            <div className="form-field">
              <input
                placeholder="Libellé (ex : Résolution)"
                value={spec.label}
                onChange={(e) => updateListItem("specs", i, { ...spec, label: e.target.value })}
              />
            </div>
            <div className="form-field">
              <input
                placeholder="Valeur (ex : 4K UHD)"
                value={spec.value}
                onChange={(e) => updateListItem("specs", i, { ...spec, value: e.target.value })}
              />
            </div>
            <button type="button" className="icon-btn" onClick={() => removeListItem("specs", i)}>
              <TrashIcon />
            </button>
          </div>
        ))}
        <button type="button" className="add-row-btn" onClick={() => addListItem("specs", { label: "", value: "" })}>
          + Ajouter une spécification
        </button>
      </div>

      <div className="admin-card">
        <h2>FAQ (questions fréquentes)</h2>
        <p className="form-hint" style={{ marginBottom: 10 }}>
          Affichée sur la fiche produit au-dessus de "Vous pourriez aimer", avec les balises SEO nécessaires pour
          apparaître en résultat enrichi ("rich snippet") dans Google.
        </p>
        {content.faq.map((item, i) => (
          <div className="repeatable-row" key={i}>
            <div className="form-field">
              <input
                placeholder="Question (ex : Quelle est l'autonomie de la batterie ?)"
                value={item.question}
                onChange={(e) => updateListItem("faq", i, { ...item, question: e.target.value })}
              />
              <textarea
                rows={2}
                placeholder="Réponse"
                value={item.answer}
                onChange={(e) => updateListItem("faq", i, { ...item, answer: e.target.value })}
                style={{ marginTop: 6 }}
              />
            </div>
            <button type="button" className="icon-btn" onClick={() => removeListItem("faq", i)}>
              <TrashIcon />
            </button>
          </div>
        ))}
        <button type="button" className="add-row-btn" onClick={() => addListItem("faq", { question: "", answer: "" })}>
          + Ajouter une question
        </button>
      </div>

      <div className="admin-card">
        <h2>Avis clients</h2>
        <ReviewsEditor reviews={content.reviews} onChange={(reviews) => set("reviews", reviews)} />
      </div>

      <div className="admin-card">
        <h2>Contenu additionnel (SEO)</h2>
        <p className="form-hint" style={{ marginBottom: 10 }}>
          Affiché sur la fiche produit sous la fiche technique. Ajoutez des blocs dans l'ordre voulu : titres,
          paragraphes (gras et liens possibles), photos, tableaux et FAQ.
        </p>
        <ContentBlocksEditor blocks={content.blocks} onChange={(blocks) => set("blocks", blocks)} />
      </div>

      <div className="admin-card">
        <h2>SEO</h2>
        <div className="form-field">
          <label>Titre meta (balise &lt;title&gt;)</label>
          <input
            value={content.seo.metaTitle}
            placeholder={content.shop.title}
            onChange={(e) => set("seo", { ...content.seo, metaTitle: e.target.value })}
          />
        </div>
        <div className="form-field">
          <label>Meta description</label>
          <textarea
            rows={2}
            value={content.seo.metaDescription}
            onChange={(e) => set("seo", { ...content.seo, metaDescription: e.target.value })}
          />
        </div>
        <div className="form-field">
          <label>Image de mise en avant (Google / partage sur les réseaux sociaux)</label>
          <p className="form-hint" style={{ marginBottom: 8 }}>
            Sans image choisie ici, la première photo ajoutée ci-dessus est utilisée par défaut.
          </p>
          <SingleImageField
            value={content.seo.featuredImage}
            onChange={(img) => set("seo", { ...content.seo, featuredImage: img })}
            altPlaceholder="Texte alternatif (SEO)"
          />
        </div>
      </div>

      {error ? <div className="banner error">{error}</div> : null}

      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <button className="btn btn-primary" type="submit" disabled={saving}>
          {saving ? "Enregistrement…" : saved ? "Enregistré ✓" : "Enregistrer"}
        </button>
        <button type="button" className="btn btn-outline" onClick={() => router.push("/admin/shopify-products")}>
          Annuler
        </button>
      </div>
    </form>
  );
}
