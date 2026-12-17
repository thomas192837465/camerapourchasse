"use client";

import { useState } from "react";
import { auth } from "@/lib/firebase";
import { uploadRemoteImageToCloudinary } from "@/lib/cloudinary";
import { isExternalReview, targetCount, toProductReview } from "@/lib/externalReviews";

// Bouton « Importer les meilleurs avis du fournisseur » de la rubrique Avis clients.
// Remplace les avis importés précédemment (les avis de vrais clients WildTrail restent intacts).
// Les photos sont recopiées sur Cloudinary : le site n'affiche aucune image hébergée chez le fournisseur.
export default function ExternalReviewsImport({ productId, supplierLink, reviews, onChange }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const imported = reviews.filter(isExternalReview).length;

  async function run() {
    setBusy(true);
    setIsError(false);
    setMessage("Lecture des avis chez le fournisseur…");
    try {
      const res = await fetch("/api/admin/external-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: await auth?.currentUser?.getIdToken(), link: supplierLink, productId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Import impossible.");
      if (!data.reviews.length) throw new Error(`Aucun avis ne remplit les critères (${data.stats.read} avis lus).`);

      const next = [];
      let failedPhotos = 0;
      for (const [i, r] of data.reviews.entries()) {
        setMessage(`Copie des photos… avis ${i + 1} sur ${data.reviews.length}`);
        const review = toProductReview(r);
        const photos = [];
        for (const p of review.photos) {
          try {
            const { url } = await uploadRemoteImageToCloudinary(p.url);
            photos.push({ url, alt: "" });
          } catch {
            failedPhotos++; // photo abandonnée plutôt qu'affichée depuis le site du fournisseur
          }
        }
        next.push({ ...review, photos });
      }

      onChange([...reviews.filter((r) => !isExternalReview(r)), ...next]);
      const withPhotos = next.filter((r) => r.photos.length).length;
      setMessage(
        `${next.length} avis importés (${withPhotos} avec photos), choisis parmi ${data.stats.eligible} avis éligibles sur ${data.stats.read} lus.` +
          (failedPhotos ? ` ${failedPhotos} photo(s) n'ont pas pu être copiées.` : "") +
          " Relisez-les, puis enregistrez la fiche."
      );
    } catch (err) {
      setIsError(true);
      setMessage(err.message || "Import impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-card" style={{ background: "var(--bg)", marginBottom: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-secondary" onClick={run} disabled={busy || !supplierLink}>
          {busy ? "Import en cours…" : imported ? "Réimporter les avis du fournisseur" : "Importer les meilleurs avis du fournisseur"}
        </button>
        <span className="form-hint">
          {supplierLink
            ? `${targetCount(productId)} avis maximum pour ce produit (entre 5 et 8 selon la fiche), photos en priorité.`
            : "Renseignez d'abord le lien fournisseur (rubrique Fournisseur)."}
        </span>
      </div>
      <p className="form-hint" style={{ margin: "10px 0 0" }}>
        Critères : 4 ou 5 étoiles, au moins 40 caractères, pas d&apos;avis qui ne parle que de la livraison ou du vendeur, pas
        de texte en double ni plus de 2 avis sur la même variante. Classement : photos, note, longueur, votes utiles, avis
        écrits en français, avis récents. Le nom affiché est le pseudonyme anonymisé de l&apos;acheteur. Sur le site, ces avis
        portent une icône boutique expliquée par une légende sous les avis (sans pays ni badge « Achat vérifié ») et ne comptent pas dans les « avis
        clients vérifiés ».
      </p>
      {message ? (
        <p style={{ margin: "10px 0 0", color: isError ? "var(--danger, #b42318)" : undefined }}>{message}</p>
      ) : null}
    </div>
  );
}
