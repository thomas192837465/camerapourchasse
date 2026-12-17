"use client";

import { auth } from "./firebase";
import { uploadRemoteImageToCloudinary } from "./cloudinary";
import { toProductReview } from "./externalReviews";

/**
 * Lit les meilleurs avis du produit chez le fournisseur (route /api/admin/external-reviews) et recopie
 * leurs photos sur Cloudinary. Renvoie les avis au format de la fiche ; n'enregistre rien.
 * Utilisé par le bouton de la fiche produit et par l'import groupé (page Liens fournisseurs).
 */
export async function fetchExternalReviews({ productId, supplierLink, onProgress = () => {} }) {
  onProgress("Lecture des avis chez le fournisseur…");
  const res = await fetch("/api/admin/external-reviews", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: await auth?.currentUser?.getIdToken(), link: supplierLink, productId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Import impossible.");
  if (!data.reviews.length) throw new Error(`Aucun avis ne remplit les critères (${data.stats.read} avis lus).`);

  const reviews = [];
  let failedPhotos = 0;
  for (const [i, r] of data.reviews.entries()) {
    onProgress(`Copie des photos… avis ${i + 1} sur ${data.reviews.length}`);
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
    reviews.push({ ...review, photos });
  }
  return { reviews, failedPhotos, stats: data.stats };
}

/** Traductions d'avis déjà importés : { externalId: { en, de, es, it, pt, da } }. */
export async function fetchReviewTranslations({ supplierLink, ids }) {
  const res = await fetch("/api/admin/external-reviews", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: await auth?.currentUser?.getIdToken(), link: supplierLink, translateIds: ids }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Traduction impossible.");
  return data.translations || {};
}
