// Service de suivi de colis 17TRACK (API v2.4). Clé : TRACK17_API_KEY (serveur uniquement).
import { createHash, timingSafeEqual } from "node:crypto";

const BASE = "https://api.17track.net/track/v2.4";
const ALREADY_REGISTERED = -18019901;

export const trackingEnabled = () => Boolean(process.env.TRACK17_API_KEY);

/** Demande à 17TRACK de surveiller ce numéro : il préviendra ensuite /api/webhooks/tracking. */
export async function registerTrackingNumber(number, orderId) {
  const res = await fetch(`${BASE}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "17token": process.env.TRACK17_API_KEY },
    body: JSON.stringify([{ number, tag: orderId, lang: "fr" }]),
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.code !== 0) throw new Error(`17TRACK a répondu ${res.status}.`);
  const rejected = json.data?.rejected?.[0];
  if (rejected && rejected.error?.code !== ALREADY_REGISTERED) {
    throw new Error(rejected.error?.message || "Numéro refusé par 17TRACK.");
  }
}

/** Signature des notifications : SHA-256 de « corps brut/clé », en hexadécimal, dans l'en-tête "sign". */
export function validSignature(rawBody, signature) {
  const key = process.env.TRACK17_API_KEY;
  if (!key || !signature) return false;
  const expected = Buffer.from(createHash("sha256").update(`${rawBody}/${key}`, "utf8").digest("hex"));
  const received = Buffer.from(String(signature).toLowerCase());
  return expected.length === received.length && timingSafeEqual(expected, received);
}
