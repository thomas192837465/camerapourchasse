"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { getAllProductsAdmin, updateProduct } from "@/lib/products";
import { isExternalReview } from "@/lib/externalReviews";
import { fetchExternalReviews, fetchReviewTranslations } from "@/lib/importExternalReviews";
import { aliexpressLinkFromId, getAllSupplierLinks, setSupplierLink } from "@/lib/productSupplier";

const sameName = (s) => (s || "").trim().toLowerCase();

// Tous les liens fournisseurs sur une seule page. Ils sont rangés dans productSupplier (lecture
// admin uniquement), jamais dans la fiche produit, qui est publique une fois publiée.
export default function AdminSupplierLinksPage() {
  const [products, setProducts] = useState([]);
  const [saved, setSaved] = useState({}); // liens enregistrés, par produit
  const [links, setLinks] = useState({}); // liens affichés (modifiés ou non)
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [bulkLog, setBulkLog] = useState([]);
  const [bulkRunning, setBulkRunning] = useState(false);
  const stopBulk = useRef(false);

  async function load() {
    const [list, stored] = await Promise.all([getAllProductsAdmin(), getAllSupplierLinks()]);
    // Ancienne valeur restée sur la fiche : reprise ici, elle sera déplacée à l'enregistrement.
    const current = Object.fromEntries(list.map((p) => [p.id, stored[p.id] || p.supplierLink || ""]));
    setProducts(list);
    setSaved(Object.fromEntries(list.map((p) => [p.id, stored[p.id] || ""])));
    setLinks(current);
  }

  useEffect(() => {
    load()
      .catch((e) => setNotice(`Lecture impossible : ${e.message}`))
      .finally(() => setLoading(false));
  }, []);

  const changed = useMemo(() => products.filter((p) => (links[p.id] || "") !== (saved[p.id] || "")), [products, links, saved]);
  const missing = products.filter((p) => !links[p.id]);

  // Brouillons importés d'AliExpress : le numéro du produit est dans l'identifiant (ali-1005…).
  // Le produit publié du même nom reçoit le même lien.
  function proposeAliexpress() {
    const byName = {};
    for (const p of products) {
      const link = aliexpressLinkFromId(p.id);
      if (link) (byName[sameName(p.name)] ||= new Set()).add(link);
    }
    let count = 0;
    const next = { ...links };
    for (const p of products) {
      if (next[p.id]) continue;
      const fromName = byName[sameName(p.name)];
      // Plusieurs brouillons AliExpress du même nom : on ne devine pas lequel est le bon.
      const link = aliexpressLinkFromId(p.id) || (fromName?.size === 1 ? [...fromName][0] : "");
      if (link) {
        next[p.id] = link;
        count++;
      }
    }
    setLinks(next);
    setNotice(`${count} lien(s) proposé(s). Vérifiez-les puis cliquez sur « Enregistrer ».`);
  }

  // Produits publiés avec un lien fournisseur enregistré et sans avis importés.
  const reviewTargets = products.filter(
    (p) => p.status === "published" && saved[p.id] && !(p.reviews || []).some(isExternalReview)
  );

  // Import groupé : pour chaque produit, mêmes critères que le bouton de la fiche, puis enregistrement
  // des avis seuls (les avis de clients WildTrail déjà présents sont conservés).
  async function importAllReviews() {
    setBulkRunning(true);
    stopBulk.current = false;
    const log = (line) => setBulkLog((l) => [...l, line]);
    setBulkLog([]);
    let ok = 0;
    for (const [i, p] of reviewTargets.entries()) {
      if (stopBulk.current) {
        log("Arrêté.");
        break;
      }
      const head = `${i + 1}/${reviewTargets.length} ${p.name}`;
      try {
        const { reviews: next, failedPhotos } = await fetchExternalReviews({ productId: p.id, supplierLink: saved[p.id] });
        await updateProduct(p.id, { reviews: [...(p.reviews || []).filter((r) => !isExternalReview(r)), ...next] });
        ok++;
        const withPhotos = next.filter((r) => r.photos.length).length;
        log(`✓ ${head} : ${next.length} avis (${withPhotos} avec photos)${failedPhotos ? `, ${failedPhotos} photo(s) non copiée(s)` : ""}`);
      } catch (e) {
        log(`✗ ${head} : ${e.message}`);
      }
      await new Promise((r) => setTimeout(r, 1500)); // rythme lent pour AliExpress
    }
    log(`Terminé : ${ok} produit(s) mis à jour.`);
    await load();
    setBulkRunning(false);
  }

  // Avis importés avant l'ajout des traductions : textes à récupérer dans les autres langues.
  const untranslated = (p) => (p.reviews || []).filter((r) => isExternalReview(r) && !r.textI18n?.en);
  const translateTargets = products.filter((p) => saved[p.id] && untranslated(p).length);

  async function translateAllReviews() {
    setBulkRunning(true);
    stopBulk.current = false;
    const log = (line) => setBulkLog((l) => [...l, line]);
    setBulkLog([]);
    let ok = 0;
    for (const [i, p] of translateTargets.entries()) {
      if (stopBulk.current) {
        log("Arrêté.");
        break;
      }
      const head = `${i + 1}/${translateTargets.length} ${p.name}`;
      try {
        const ids = untranslated(p).map((r) => String(r.id).replace(/^ext-/, ""));
        const tr = await fetchReviewTranslations({ supplierLink: saved[p.id], ids });
        let found = 0;
        const reviews = (p.reviews || []).map((r) => {
          const t = isExternalReview(r) ? tr[String(r.id).replace(/^ext-/, "")] : null;
          if (!t?.en) return r;
          found++;
          return { ...r, textI18n: t };
        });
        if (found) await updateProduct(p.id, { reviews });
        ok += found ? 1 : 0;
        log(`${found ? "✓" : "✗"} ${head} : ${found}/${ids.length} avis traduits`);
      } catch (e) {
        log(`✗ ${head} : ${e.message}`);
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    log(`Terminé : ${ok} produit(s) traduits.`);
    await load();
    setBulkRunning(false);
  }

  async function saveAll() {
    setSaving(true);
    setNotice("");
    let done = 0;
    try {
      for (const p of changed) {
        await setSupplierLink(p.id, links[p.id] || "");
        done++;
      }
      await load();
      setNotice(`${done} lien(s) enregistré(s).`);
    } catch (e) {
      setNotice(`Arrêt après ${done} lien(s) enregistré(s) : ${e.message}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="admin-header">
        <div>
          <h1>Liens fournisseurs</h1>
          <p>
            {loading
              ? "Chargement…"
              : `${products.length} produit(s), ${missing.length} sans lien, ${changed.length} modification(s) non enregistrée(s)`}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-secondary" onClick={proposeAliexpress} disabled={loading || saving}>
            Proposer les liens AliExpress
          </button>
          <button type="button" className="btn btn-primary" onClick={saveAll} disabled={loading || saving || !changed.length}>
            {saving ? "Enregistrement…" : `Enregistrer (${changed.length})`}
          </button>
        </div>
      </div>

      <div className="admin-card">
        <h2>Avis du fournisseur</h2>
        <p className="form-hint" style={{ marginTop: 0 }}>
          Importe les meilleurs avis (5 à 8 par produit, photos en priorité) sur les produits publiés qui ont un lien
          fournisseur et pas encore d&apos;avis importés : {reviewTargets.length} produit(s). Les avis sont enregistrés
          directement sur les fiches ; ils restent modifiables ensuite dans chaque fiche.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={importAllReviews}
            disabled={loading || bulkRunning || saving || !reviewTargets.length}
          >
            {bulkRunning ? "Import en cours…" : `Importer les avis (${reviewTargets.length} produits)`}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={translateAllReviews}
            disabled={loading || bulkRunning || saving || !translateTargets.length}
          >
            {`Traduire les avis déjà importés (${translateTargets.length} produits)`}
          </button>
          {bulkRunning ? (
            <button type="button" className="btn" onClick={() => (stopBulk.current = true)}>
              Arrêter après ce produit
            </button>
          ) : null}
        </div>
        {bulkLog.length ? (
          <ul className="bulk-review-log" style={{ margin: "12px 0 0", paddingLeft: 18, fontSize: "0.85rem" }}>
            {bulkLog.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        ) : null}
      </div>

      {notice ? (
        <div className="admin-card">
          <p style={{ margin: 0 }}>{notice}</p>
        </div>
      ) : null}

      <div className="admin-card">
        <p className="form-hint" style={{ marginTop: 0 }}>
          Visibles uniquement dans l&apos;admin (fiche produit et commandes), jamais sur le site ni dans la partie publique de la base.
        </p>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Produit</th>
              <th>Statut</th>
              <th>Lien chez le fournisseur</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => {
              const link = links[p.id] || "";
              const isChanged = link !== (saved[p.id] || "");
              return (
                <tr key={p.id}>
                  <td>
                    <Link href={`/admin/products/${p.id}`}>{p.name}</Link>
                  </td>
                  <td>
                    <span className={`status-pill ${p.status === "draft" ? "draft" : ""}`}>
                      {p.status === "draft" ? "Brouillon" : "Publié"}
                    </span>
                  </td>
                  <td style={{ width: "50%" }}>
                    <input
                      type="url"
                      placeholder="https://www.aliexpress.com/item/..."
                      value={link}
                      onChange={(e) => setLinks((l) => ({ ...l, [p.id]: e.target.value }))}
                      style={{ width: "100%", fontWeight: isChanged ? 600 : undefined }}
                    />
                  </td>
                  <td className="row-actions">
                    {link ? (
                      <a href={link} target="_blank" rel="noreferrer">
                        Ouvrir
                      </a>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
