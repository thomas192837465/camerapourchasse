// Avis importés de la page fournisseur (AliExpress) : lecture des réponses AliExpress et choix des
// meilleurs avis. Sans dépendance : utilisé par la route API (serveur) et par l'admin (navigateur).
//
// Un avis importé n'est PAS un avis de client WildTrail : il porte source: "external", n'a jamais le
// badge « Achat vérifié », n'entre pas dans les données structurées Google ni dans le décompte
// « avis clients vérifiés ». Le nom affiché est le pseudonyme (anonymisé) de l'acheteur d'origine.

/** Numéro de produit AliExpress dans un lien (ou un numéro seul), sinon null. */
export function aliexpressIdFromLink(text) {
  const raw = String(text || "").trim();
  if (/^\d{8,20}$/.test(raw)) return raw;
  const m = raw.match(/\/(?:item|i)\/(?:[^/?#"']+\/)?(\d{8,20})\.html/) || raw.match(/[?&]productIds?=(\d{8,20})/);
  return m ? m[1] : null;
}

const MONTHS = {
  janv: 1, jan: 1, févr: 2, fevr: 2, fév: 2, feb: 2, mars: 3, mar: 3, avr: 4, apr: 4, mai: 5, may: 5,
  juin: 6, jun: 6, juil: 7, juill: 7, jul: 7, août: 8, aout: 8, aug: 8, sept: 9, sep: 9, oct: 10, nov: 11, déc: 12, dec: 12,
};

/** "26 déc. 2025" → "2025-12-26" ("" si illisible). */
export function parseReviewDate(text) {
  const m = String(text || "").toLowerCase().match(/(\d{1,2})\s+([a-zéû]+)\.?\s+(\d{4})/);
  const month = m && MONTHS[m[2]];
  if (!month) return "";
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

function imageUrl(item) {
  const value = typeof item === "string" ? item : item?.imgUrl || item?.url || "";
  const url = value.startsWith("//") ? "https:" + value : value.replace(/^http:/, "https:");
  return url.startsWith("https://") ? url : null;
}

/** Avis brut d'AliExpress → format neutre. */
export function normalizeAliexpressReview(r) {
  const score = Number(r.buyerEval) || 0;
  return {
    externalId: String(r.evaluationIdStr || r.evaluationId || ""),
    // Acheteur anonyme sur AliExpress : nom générique (« Acheteur AliExpress ») remplacé, pour ne
    // pas afficher le nom du fournisseur sur le site.
    name: String(r.anonymous) === "true" || /aliexpress|shopper/i.test(r.buyerName || "") ? "Acheteur anonyme" : String(r.buyerName || "").trim(),
    country: String(r.buyerCountry || "").toUpperCase(),
    rating: score > 5 ? Math.round(score / 20) : score,
    date: parseReviewDate(r.evalDate),
    variant: String(r.skuInfo || ""),
    text: String(r.buyerTranslationFeedback || r.buyerFeedback || "").replace(/\s+/g, " ").trim(),
    originalText: String(r.buyerFeedback || "").replace(/\s+/g, " ").trim(),
    photos: [...new Set((r.images || []).map(imageUrl).filter(Boolean))],
    upVotes: Number(r.upVoteCount) || 0,
    aiGenerated: String(r.aigc) === "true",
  };
}

// Avis qui parlent surtout de la commande chez le fournisseur (délai, colis, vendeur...) :
// sans intérêt pour un client WildTrail, et trompeurs sur nos propres délais.
const ORDER_TALK = /\b(vendeu?r|seller|livr(aison|é|e)|exp[ée]di|colis|paquet|douane|transporteur|dhl|aliexpress|commande (arriv|re[çc]u)|arriv[ée]e? (en|apr[eè]s|rapidement|vite)|jours? de livraison)/i;
const EMPTY_PRAISE = /^(tr[eè]s )?(bien|bon|top|ok|parfait|super|conforme|merci|good|excellent)[\s.!]*$/i;
const FRENCH_SPEAKING = new Set(["FR", "BE", "CH", "LU", "CA", "MC"]);

/** Critères d'un bon avis. Renvoie null si l'avis est écarté, sinon un score (plus haut = mieux). */
export function scoreReview(r) {
  if (!r.name || r.rating < 4 || r.aiGenerated) return null;
  if (r.text.length < 40 || EMPTY_PRAISE.test(r.text)) return null;
  // Jamais d'avis qui nomme le fournisseur (le site ne doit pas révéler d'où viennent les produits).
  if (/ali\s?express|alibaba|alicdn/i.test(`${r.text} ${r.originalText}`)) return null;
  if (ORDER_TALK.test(r.text) && r.text.length < 120) return null; // ne parle que de la livraison
  let score = 0;
  if (r.photos.length) score += 100 + 10 * Math.min(r.photos.length, 3); // photos en priorité
  score += r.rating === 5 ? 20 : 5;
  score += Math.min(r.text.length, 400) / 10; // avis détaillé
  score += Math.min(r.upVotes, 10) * 2; // jugé utile par d'autres acheteurs
  if (FRENCH_SPEAKING.has(r.country)) score += 10; // écrit en français, pas traduit
  if (ORDER_TALK.test(r.text)) score -= 30;
  if (r.date) score += Math.max(0, 15 - (Date.now() - Date.parse(r.date)) / (30 * 864e5)); // récent
  return score;
}

/** Nombre d'avis à garder pour un produit : de 5 à 8, stable pour un même produit. */
export function targetCount(productId) {
  let h = 0;
  for (const c of String(productId || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 5 + (h % 4);
}

/**
 * Les meilleurs avis : écarte les avis faibles, classe les autres (photos d'abord), évite les doublons
 * de texte et plus de 2 avis sur la même variante, et en garde de 5 à 8 (moins s'il n'y en a pas assez).
 */
export function pickBestReviews(reviews, productId, max = targetCount(productId)) {
  const ranked = reviews
    .map((r) => ({ r, score: scoreReview(r) }))
    .filter((x) => x.score !== null)
    .sort((a, b) => b.score - a.score);
  const picked = [];
  const texts = new Set();
  const perVariant = {};
  for (const pass of [2, Infinity]) {
    for (const { r } of ranked) {
      if (picked.length >= max) break;
      const key = r.text.toLowerCase().slice(0, 60);
      if (picked.includes(r) || texts.has(key)) continue;
      if ((perVariant[r.variant] || 0) >= pass) continue;
      picked.push(r);
      texts.add(key);
      perVariant[r.variant] = (perVariant[r.variant] || 0) + 1;
    }
  }
  return picked;
}

/** Avis choisi → avis de la fiche produit (photos à recopier ensuite sur Cloudinary). */
export function toProductReview(r) {
  return {
    id: `ext-${r.externalId}`,
    source: "external",
    name: r.name,
    avatar: { url: "", alt: "" },
    rating: r.rating,
    text: r.text,
    // Texte dans les autres langues du site (traductions AliExpress), affiché selon la langue choisie.
    textI18n: r.translations || {},
    originalText: r.originalText !== r.text ? r.originalText : "",
    date: r.date,
    variant: r.variant,
    photos: r.photos.slice(0, 4).map((url) => ({ url, alt: "" })),
  };
}

export const isExternalReview = (r) => r?.source === "external";
