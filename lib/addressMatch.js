// Rapprochement d'une commande AliExpress avec une commande WildTrail : même adresse de livraison.
// Pas d'identifiant commun, donc un score sur le code postal, le nom et la rue.

const strip = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const words = (s) => strip(s).replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
const digits = (s) => String(s || "").replace(/\D/g, "");

// Mots qui ne distinguent pas une rue d'une autre.
const STREET_NOISE = new Set([
  "rue", "avenue", "av", "bd", "boulevard", "chemin", "impasse", "allee", "route", "place", "de", "du", "des",
  "la", "le", "les", "cedex", "apt", "appartement", "bat", "batiment", "residence", "lieu", "dit", "et", "d", "l",
]);

const streetWords = (s) => words(s).filter((w) => !STREET_NOISE.has(w) && !/^\d+$/.test(w) && w.length > 1);
const houseNumber = (s) => (strip(s).match(/\b\d{1,4}\b/) || [""])[0];

/** @returns {{ score: number, reasons: string[] }} de 0 à 100. */
export function matchScore(order, ali) {
  const customer = order.customer || {};
  const address = ali.address || {};
  let score = 0;
  const reasons = [];

  const zip = digits(customer.postalCode);
  if (zip && zip === digits(address.zip)) {
    score += 40;
    reasons.push("code postal");
  }

  const mine = new Set(words(`${customer.firstName || ""} ${customer.lastName || customer.name || ""}`).filter((w) => w.length > 1));
  const common = words(address.name).filter((w) => mine.has(w)).length;
  if (common >= 2) {
    score += 30;
    reasons.push("prénom et nom");
  } else if (common === 1) {
    score += 15;
    reasons.push("nom");
  }

  const mineStreet = `${customer.address || ""}`;
  const theirStreet = `${address.line1 || ""} ${address.line2 || ""}`;
  const a = streetWords(mineStreet);
  const b = new Set(streetWords(theirStreet));
  if (a.length && b.size) {
    const shared = a.filter((w) => b.has(w)).length;
    const ratio = shared / Math.min(a.length, b.size);
    if (ratio > 0) {
      score += Math.round(ratio * 20);
      reasons.push("rue");
    }
  }
  const number = houseNumber(mineStreet);
  if (number && number === houseNumber(theirStreet)) {
    score += 10;
    reasons.push("numéro");
  }

  // La commande fournisseur est passée après la commande client, pas des mois avant ou après.
  const ordered = Number(order.orderedAt) || 0;
  const placed = Number(ali.date) || 0;
  if (ordered && placed && (placed < ordered - 2 * 86400000 || placed > ordered + 60 * 86400000)) {
    score -= 30;
    reasons.push("date incohérente");
  }
  return { score: Math.max(0, score), reasons };
}

export const AUTO_LINK_SCORE = 85;
export const SUGGEST_SCORE = 55;

/**
 * Meilleure correspondance d'une commande AliExpress parmi les commandes WildTrail.
 * `auto` : assez sûre et nettement devant la suivante pour être liée sans confirmation.
 */
export function bestMatch(ali, orders) {
  const ranked = orders
    .map((order) => ({ order, ...matchScore(order, ali) }))
    .filter((m) => m.score >= SUGGEST_SCORE)
    .sort((x, y) => y.score - x.score);
  const [first, second] = ranked;
  return {
    ranked,
    auto: Boolean(first && first.score >= AUTO_LINK_SCORE && (!second || first.score - second.score >= 15)) ? first : null,
  };
}
