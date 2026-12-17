"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getAllProductsAdmin } from "@/lib/products";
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
