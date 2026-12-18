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
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/([,;:])\1+/g, "$1")
    .replace(/^[\s,.:;-]+|[\s,:;-]+$/g, "")
    .trim();
}

// Étapes de la barre d'avancement, d'après le statut Cainiao.
function progressStep(status, rate) {
  const s = String(status || "").toUpperCase();
  if (/SIGN|DELIVERED/.test(s) && !/FAIL/.test(s)) return 4;
  if (/DELIVERING|OUT_FOR|PICKUP|WAIT4|STA_/.test(s)) return 3;
  if (/ARRIVED_AT_DEST|DEST_|CUSTOMS|CLEARANCE|IMPORT/.test(s)) return 3;
  if (/DEPART|TRANSIT|LH_|PICKEDUP|SHIPPED|ACCEPT/.test(s)) return 2;
  if (typeof rate === "number" && rate >= 1) return 4;
  if (typeof rate === "number" && rate > 0.5) return 3;
  if (typeof rate === "number" && rate > 0) return 2;
  return 1;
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
    // « En attente de l'envoi du vendeur » : pas montré, la page affiche « Colis expédié ».
    statusText: /SELLER|PREPAR/i.test(m.status || "") ? "" : clean(m.statusDesc, realNumber),
    emptyText: clean(m.noTrackingDataDesc, realNumber),
    step: progressStep(m.status, m.processInfo?.progressRate),
    destCountry: m.destCountry || "",
    events,
  };
}

async function lookup(publicNumber, lang) {
  const snap = await adminDb().collection("orders").where("shipping.publicNumber", "==", publicNumber).limit(1).get();
  if (snap.empty) return { found: false };
  const order = snap.docs[0].data();
  const realNumber = order.shipping?.trackingNumber || "";
  const base = {
    found: true,
    number: publicNumber,
    delivered: order.status === "livree",
    cancelled: order.status === "annulee",
    items: (order.items || []).map((i) => ({ name: i.name, variant: i.variant || "", qty: i.quantity || i.qty || 1 })),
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
const cachedLookup = unstable_cache(lookup, ["public-tracking-v1"], { revalidate: 600 });

export async function getPublicTracking(input, lang = "fr") {
  const n = normalizePublicNumber(input);
  if (!isPublicNumber(n)) return { found: false, invalid: true };
  return cachedLookup(n, lang);
}
