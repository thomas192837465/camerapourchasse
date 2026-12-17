"use client";

// Chargeur d'images de next/image : les images sont redimensionnées par Cloudinary (plan gratuit)
// au lieu de l'optimisation d'images de Vercel (5 000 transformations / 30 jours sur le plan
// gratuit, dépassé en décembre 2026 : photos en erreur 402).
// - photo déjà sur Cloudinary (admin, avis) : transformation insérée dans son adresse ;
// - photo du dossier public/ envoyée sur Cloudinary (scripts/envoyer-images-cloudinary.mjs,
//   liste dans lib/local-images.json) : servie depuis Cloudinary ("site/<chemin>") ;
// - toute autre image : servie telle quelle, sans redimensionnement (jamais d'image cassée).
import localImages from "./local-images.json";

const CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "apk8puep";
const LOCAL = new Set(localImages);

export default function imageLoader({ src, width, quality }) {
  // q_auto:good pour les images demandées en haute qualité (bannières), q_auto sinon.
  const t = `f_auto,c_limit,w_${width},${quality >= 85 ? "q_auto:good" : "q_auto"}`;
  if (/^https:\/\/res\.cloudinary\.com\/[^/]+\/(image|video)\/upload\//.test(src)) {
    return src.replace(/\/(image|video)\/upload\//, (m) => `${m}${t}/`);
  }
  const local = src.split("?")[0];
  if (LOCAL.has(local)) {
    return `https://res.cloudinary.com/${CLOUD}/image/upload/${t}/site${local.replace(/\.(jpe?g|png|webp|avif)$/i, "")}`;
  }
  return src;
}
