"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getOrderById, updateOrder, deleteOrder, ORDER_STATUSES } from "@/lib/orders";
import { getProductById } from "@/lib/products";
import { getSupplierLink } from "@/lib/productSupplier";
import { auth } from "@/lib/firebase";
import { TRACKING_STAGES } from "@/lib/trackingStages";

function CopyButton({ text, label = "Copier" }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Presse-papiers indisponible (permissions navigateur) — rien à faire de plus ici.
    }
  }

  if (!text) return null;

  return (
    <button
      type="button"
      onClick={handleCopy}
      style={{
        fontSize: "0.72rem",
        background: "none",
        border: "1px solid var(--border)",
        borderRadius: 6,
        padding: "2px 8px",
        marginLeft: 8,
        color: copied ? "var(--green-700)" : "var(--ink-soft)",
        cursor: "pointer",
      }}
    >
      {copied ? "Copié ✓" : label}
    </button>
  );
}

export default function AdminOrderDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const [order, setOrder] = useState(null);
  const [shipping, setShipping] = useState({ carrier: "", trackingNumber: "", trackingUrl: "" });
  const [status, setStatus] = useState("nouvelle");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [supplierLinks, setSupplierLinks] = useState({});
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    getOrderById(id).then((o) => {
      setOrder(o);
      if (o) {
        setShipping(o.shipping || { carrier: "", trackingNumber: "", trackingUrl: "" });
        setStatus(o.status || "nouvelle");
        Promise.all(
          (o.items || []).map((it) =>
            it.productId
              ? getProductById(it.productId)
                  .then(async (p) => [it.productId, await getSupplierLink(it.productId, p?.supplierLink).catch(() => p?.supplierLink || "")])
                  .catch(() => [it.productId, ""])
              : Promise.resolve([it.productId, ""])
          )
        ).then((entries) => setSupplierLinks(Object.fromEntries(entries)));
      }
    });
  }, [id]);

  async function handleSave() {
    setSaving(true);
    try {
      await updateOrder(id, { status, shipping });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  }

  // Suivi et e-mails au client : passent par le serveur (clés Resend et 17TRACK privées).
  async function callTracking(body) {
    setSending(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/orders/tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: await auth.currentUser?.getIdToken(), orderId: id, ...body }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const fresh = await getOrderById(id);
      setOrder(fresh);
      setShipping(fresh.shipping);
      setStatus(fresh.status);
      setNotice({ message: data.message });
    } catch (err) {
      setNotice({ error: true, message: err.message || "Une erreur est survenue." });
    } finally {
      setSending(false);
    }
  }

  function sendStage(stage) {
    const { label } = TRACKING_STAGES[stage];
    if (window.confirm(`Envoyer au client l'e-mail « ${label} » ?`)) callTracking({ stage });
  }

  // Pour une commande Shopify supprimée côté Shopify après coup (commande de test, par exemple) :
  // le webhook ne gère que la création, donc ce ménage manuel reste nécessaire pour les commandes
  // déjà importées avant qu'on ajoute la synchronisation de suppression (voir webhooks/shopify).
  async function handleDelete() {
    if (!window.confirm("Supprimer définitivement cette commande de l'admin WildTrail ? Cette action est irréversible.")) {
      return;
    }
    setDeleting(true);
    try {
      await deleteOrder(id);
      router.push("/admin/orders");
    } catch {
      setDeleting(false);
    }
  }

  if (!order) return <p>Chargement…</p>;

  return (
    <>
      <div className="admin-header">
        <div>
          <h1>Commande {id}</h1>
          <p>Passée le {order.createdAt?.seconds ? new Date(order.createdAt.seconds * 1000).toLocaleString("fr-FR") : "—"}</p>
        </div>
        <button className="btn btn-outline" onClick={() => router.push("/admin/orders")}>
          ← Retour
        </button>
      </div>

      <div className="admin-card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
          <h2 style={{ marginBottom: 0 }}>Client</h2>
          <CopyButton
            text={[
              order.customer?.name,
              order.customer?.address,
              `${order.customer?.postalCode || ""} ${order.customer?.city || ""}`.trim(),
              order.customer?.country,
              order.customer?.phone,
            ]
              .filter(Boolean)
              .join("\n")}
            label="Copier toute l'adresse"
          />
        </div>
        <p className="form-hint" style={{ marginBottom: 10 }}>
          À coller dans le formulaire de livraison AliExpress au moment de passer la commande fournisseur.
        </p>
        <p>
          {order.customer?.name}
          <CopyButton text={order.customer?.name} />
        </p>
        <p className="form-hint">
          {order.customer?.email} · {order.customer?.phone}
          <CopyButton text={order.customer?.phone} label="Copier le tél." />
        </p>
        <p className="form-hint">
          {order.customer?.address}, {order.customer?.postalCode} {order.customer?.city}, {order.customer?.country}
          <CopyButton
            text={`${order.customer?.address}, ${order.customer?.postalCode} ${order.customer?.city}, ${order.customer?.country}`}
            label="Copier l'adresse"
          />
        </p>
      </div>

      <div className="admin-card">
        <h2>Articles</h2>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Produit</th>
              <th>Variante</th>
              <th>Qté</th>
              <th>Prix</th>
              <th>Fournisseur</th>
            </tr>
          </thead>
          <tbody>
            {order.items?.map((it, i) => (
              <tr key={i}>
                <td>
                  {it.name}
                  {it.supplierVariant ? <span className="form-hint" style={{ display: "block" }}>Version fournisseur : {it.supplierVariant}</span> : null}
                </td>
                <td>{it.variant || "—"}</td>
                <td>{it.qty}</td>
                <td>€{Number(it.price).toFixed(2).replace(".", ",")}</td>
                <td>
                  {supplierLinks[it.productId] ? (
                    <a href={supplierLinks[it.productId]} target="_blank" rel="noreferrer">
                      Commander →
                    </a>
                  ) : (
                    <span className="form-hint">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {order.discount ? (
          <div className="summary-row" style={{ marginTop: 14 }}>
            <span>Code {order.discount.code}</span>
            <span>-€{Number(order.discount.amount).toFixed(2).replace(".", ",")}</span>
          </div>
        ) : null}
        <div className="summary-row total" style={{ marginTop: 14 }}>
          <span>Total</span>
          <span>€{Number(order.total).toFixed(2).replace(".", ",")}</span>
        </div>
      </div>

      <div className="admin-card">
        <h2>Statut & suivi</h2>
        <p className="form-hint" style={{ marginBottom: 14 }}>
          {order.source === "shopify" ? "Commande importée de Shopify" : order.source === "stripe" ? "Commande payée par Stripe" : "Commande du site"}. Saisis le numéro de suivi AliExpress : le client est prévenu par
          e-mail, puis à chaque étape si le suivi automatique est actif.
        </p>
        <div className="form-grid">
          <div className="form-field">
            <label>Statut</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {ORDER_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label>Transporteur</label>
            <input value={shipping.carrier} onChange={(e) => setShipping({ ...shipping, carrier: e.target.value })} />
          </div>
          <div className="form-field">
            <label>Numéro de suivi AliExpress</label>
            <input
              value={shipping.trackingNumber}
              onChange={(e) => setShipping({ ...shipping, trackingNumber: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label>Numéro WildTrail donné au client</label>
            {shipping.publicNumber ? (
              <p style={{ margin: "8px 0 0" }}>
                <strong>{shipping.publicNumber}</strong> ·{" "}
                <a href={`/suivi?numero=${shipping.publicNumber}`} target="_blank" rel="noopener noreferrer">
                  voir la page de suivi
                </a>
              </p>
            ) : (
              <p className="form-hint" style={{ margin: "8px 0 0" }}>
                Créé au premier « Enregistrer le suivi et prévenir le client ». Le client ne voit jamais le numéro AliExpress.
              </p>
            )}
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <button
            className="btn btn-primary"
            onClick={() => callTracking(shipping)}
            disabled={sending || !shipping.trackingNumber?.trim()}
          >
            {sending ? "Envoi…" : "Enregistrer le suivi et prévenir le client"}
          </button>
          <button className="btn btn-outline" onClick={handleSave} disabled={saving}>
            {saving ? "Enregistrement…" : saved ? "Enregistré ✓" : "Enregistrer sans e-mail"}
          </button>
        </div>
        {notice ? (
          <div className={`banner ${notice.error ? "error" : "warning"}`} role="status" style={{ marginTop: 14 }}>
            {notice.message}
          </div>
        ) : null}

        {order.shipping?.trackingNumber ? (
          <>
            <p className="form-hint" style={{ margin: "18px 0 8px" }}>
              Envoyer l&apos;e-mail d&apos;une étape à la main (✓ = déjà envoyé) :
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {Object.entries(TRACKING_STAGES).map(([key, stage]) => (
                <button key={key} type="button" className="btn btn-outline btn-sm" disabled={sending} onClick={() => sendStage(key)}>
                  {stage.label}
                  {order.trackingStages?.[key]?.status === "sent" ? " ✓" : ""}
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>

      <div className="admin-card">
        <h2>Zone de danger</h2>
        <p className="form-hint" style={{ marginBottom: 14 }}>
          Supprime cette commande de l'admin WildTrail uniquement — sans effet sur Shopify. À utiliser pour
          nettoyer une commande de test déjà supprimée côté Shopify mais encore visible ici.
        </p>
        <button className="btn btn-outline" style={{ color: "var(--gold)" }} onClick={handleDelete} disabled={deleting}>
          {deleting ? "Suppression…" : "Supprimer cette commande"}
        </button>
      </div>
    </>
  );
}
