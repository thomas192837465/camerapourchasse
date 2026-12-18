// Suivi de colis interne (phase de test, 18/12/2026).
// Chaque commande expédiée reçoit un numéro WildTrail (ex : WT7K3M9QX2P4) envoyé au client. Sur la
// page /suivi, ce numéro retrouve la commande, puis l'avancement du vrai colis est lu chez Cainiao
// (transporteur d'AliExpress, service public sans clé) et affiché sur le site. Le numéro du
// fournisseur n'est jamais montré au client.
import { randomInt } from "node:crypto";
import { unstable_cache } from "next/cache";
import { adminDb } from "./firebaseAdmin";

// Sans 0/O, 1/I/L : le numéro se recopie sans erreur.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generatePublicNumber() {
  let out = "WT";
  for (let i = 0; i < 10; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

/** Saisie du client → numéro comparable (majuscules, sans espaces ni tirets). */
export const normalizePublicNumber = (input) =>
  String(input || "")
    .toUpperCase()
    .replace(/[\s-]/g, "");

export const isPublicNumber = (n) => /^WT[A-Z0-9]{10}$/.test(n);

export const trackingPagePath = (publicNumber) => `/suivi?numero=${encodeURIComponent(publicNumber)}`;

const CAINIAO_LANG = { fr: "fr-FR", en: "en-US", de: "de-DE", es: "es-ES", it: "it-IT", pt: "pt-PT", da: "en-US" };

// Le texte des étapes vient du transporteur : on retire le vrai numéro et les noms de la plateforme.
function clean(text, realNumber) {
  let out = String(text || "");
  if (realNumber) out = out.split(realNumber).join("");
  return out
    .replace(/ali\s*express/gi, "")
    .replace(/cainiao|菜鸟/gi, "")
    // Ville entre crochets (« [Fenggang Town] A quitté le centre de tri ») : retirée.
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/([,;:])\1+/g, "$1")
    .replace(/^[\s,.:;-]+|[\s,:;-]+$/g, "")
    .trim();
}

// Étape de la barre d'avancement (1 expédié, 2 en transit, 3 arrivé dans le pays, 4 livré).
// Le statut global de Cainiao n'est pas fiable (« DELIVERING » alors que le colis est encore à
// l'entrepôt de départ) : on compte les points allumés de son parcours (pays de départ, pays
// d'arrivée, livré).
function progressStep(m) {
  if (/SELLER|PREPAR/i.test(m.status || "")) return 1;
  const points = m.processInfo?.progressPointList || [];
  if (points.length) {
    // 3 ou 4 points (départ, arrivée, [destination,] livré) : livré seulement si le dernier est allumé.
    const lit = points.filter((p) => p.light).length;
    if (points[points.length - 1]?.light) return 4;
    if (lit >= 2) return 3;
    return lit || (m.detailList || []).length ? 2 : 1;
  }
  const s = String(m.status || "").toUpperCase();
  if (/SIGN|DELIVERED/.test(s) && !/FAIL/.test(s)) return 4;
  return (m.detailList || []).length ? 2 : 1;
}

async function fetchCarrier(realNumber, lang) {
  const url = `https://global.cainiao.com/global/detail.json?mailNos=${encodeURIComponent(realNumber)}&lang=${CAINIAO_LANG[lang] || "fr-FR"}`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Cainiao ${res.status}`);
  const json = await res.json();
  const m = json?.module?.[0];
  if (!json?.success || !m) throw new Error("Réponse Cainiao vide");
  const events = (m.detailList || [])
    .map((d) => ({
      time: d.timeStr || (d.time ? new Date(d.time).toISOString().slice(0, 16).replace("T", " ") : ""),
      zone: d.timeZone || "",
      text: clean(d.standerdDesc || d.desc || d.descTitle, realNumber),
    }))
    .filter((e) => e.text);
  return {
    // Étape en cours selon le dernier événement (« À l'entrepôt », « En transit »…). Vide si aucun :
    // la page affiche alors le nom de l'étape de la barre d'avancement.
    statusText: clean((m.detailList || []).find((d) => d.group?.nodeDesc)?.group.nodeDesc, realNumber),
    emptyText: clean(m.noTrackingDataDesc, realNumber),
    step: progressStep(m),
    destCountry: m.destCountry || "",
    events,
  };
}

/** Colis d'une commande : liste « parcels », ou l'ancien champ unique (commandes d'avant 18/12/2026). */
export function orderParcels(shipping = {}) {
  if (Array.isArray(shipping.parcels) && shipping.parcels.length) return shipping.parcels;
  return shipping.trackingNumber ? [{ trackingNumber: shipping.trackingNumber, publicNumber: shipping.publicNumber || "", items: [] }] : [];
}

async function lookup(publicNumber, lang) {
  const snap = await adminDb().collection("orders").where("shipping.publicNumbers", "array-contains", publicNumber).limit(1).get();
  if (snap.empty) return { found: false };
  const order = snap.docs[0].data();
  const parcels = orderParcels(order.shipping);
  const index = parcels.findIndex((p) => p.publicNumber === publicNumber);
  const parcel = parcels[index] || {};
  const realNumber = parcel.trackingNumber || "";
  const all = order.items || [];
  // Articles de ce colis ; aucun coché dans l'admin = toute la commande.
  const items = (parcel.items?.length ? parcel.items.map((i) => all[i]).filter(Boolean) : all).map((i) => ({
    name: i.name,
    variant: i.variant || "",
    qty: i.quantity || i.qty || 1,
  }));
  const base = {
    found: true,
    number: publicNumber,
    parcel: parcels.length > 1 ? { index: index + 1, count: parcels.length } : null,
    delivered: order.status === "livree",
    cancelled: order.status === "annulee",
    items,
  };
  if (!realNumber) return { ...base, carrier: null };
  try {
    const carrier = await fetchCarrier(realNumber, lang);
    if (base.delivered) carrier.step = 4;
    return { ...base, carrier };
  } catch (err) {
    console.error("Suivi Cainiao :", err.message);
    return { ...base, carrier: null, carrierDown: true };
  }
}

// 10 minutes de cache par numéro et par langue : protège le quota Firestore et le service de suivi.
const cachedLookup = unstable_cache(lookup, ["public-tracking-v3"], { revalidate: 600 });

export async function getPublicTracking(input, lang = "fr") {
  const n = normalizePublicNumber(input);
  if (!isPublicNumber(n)) return { found: false, invalid: true };
  return cachedLookup(n, lang);
}
