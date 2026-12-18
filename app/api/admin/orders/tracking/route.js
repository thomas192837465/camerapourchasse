import { NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/adminAuth";
import { adminDb } from "@/lib/firebaseAdmin";
import { notifyStage } from "@/lib/shippingNotify";
import { registerTrackingNumber, trackingEnabled } from "@/lib/track17";
import { TRACKING_STAGES } from "@/lib/trackingStages";
import { generatePublicNumber, orderParcels, trackingPagePath } from "@/lib/publicTracking";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.wildtrail.fr").replace(/\/$/, "");

const fail = (error, status = 400) => NextResponse.json({ error }, { status });

const OUTCOME = {
  sent: "E-mail envoyé au client.",
  skipped: "E-mail non envoyé : Resend n'est pas configuré.",
  ignored: "Aucun e-mail à envoyer (déjà envoyé, commande annulée ou sans adresse e-mail).",
};

// Admin → Commande : enregistre le numéro de suivi, le confie à 17TRACK et prévient le client ;
// ou envoie à la demande l'e-mail d'une étape.
export async function POST(request) {
  try {
    const { idToken, orderId, stage, trackingNumber, parcels, carrier, notify } = await request.json();
    if (!(await verifyAdmin(idToken))) return fail("Accès réservé aux administrateurs.", 403);
    if (!/^[\w-]{1,100}$/.test(orderId || "")) return fail("Commande invalide.");

    const ref = adminDb().collection("orders").doc(orderId);
    const order = (await ref.get()).data();
    if (!order) return fail("Commande introuvable.", 404);

    if (stage) {
      if (!TRACKING_STAGES[stage]) return fail("Étape inconnue.");
      return NextResponse.json({ message: OUTCOME[await notifyStage(orderId, stage, { manual: true })] });
    }

    // Un colis par numéro AliExpress (une commande peut partir en plusieurs colis), chacun avec
    // les articles qu'il contient. Chaque colis reçoit un numéro WildTrail, donné au client.
    const list = Array.isArray(parcels) ? parcels : [{ trackingNumber, items: [] }];
    const itemCount = (order.items || []).length;
    const cleaned = [];
    for (const p of list.slice(0, 10)) {
      const number = String(p?.trackingNumber || "").replace(/\s+/g, "").toUpperCase();
      if (!number) continue;
      if (!/^[A-Z0-9-]{5,50}$/.test(number)) return fail(`Numéro de suivi invalide : ${number} (5 à 50 lettres ou chiffres).`);
      if (cleaned.some((c) => c.trackingNumber === number)) return fail(`Numéro saisi deux fois : ${number}.`);
      const items = [...new Set((p.items || []).map(Number))].filter((i) => Number.isInteger(i) && i >= 0 && i < itemCount);
      cleaned.push({ trackingNumber: number, items });
    }
    if (!cleaned.length) return fail("Saisis au moins un numéro de suivi.");

    // Le numéro WildTrail d'un colis reste le même si on réenregistre (même numéro AliExpress,
    // ou même position quand le numéro AliExpress est corrigé).
    const previous = orderParcels(order.shipping);
    const used = new Set();
    const result = cleaned.map((p, i) => {
      const same = previous.find((o) => o.trackingNumber === p.trackingNumber && o.publicNumber && !used.has(o.publicNumber));
      const atIndex = previous[i]?.publicNumber && !used.has(previous[i].publicNumber) && !cleaned.some((c) => c.trackingNumber === previous[i].trackingNumber) ? previous[i].publicNumber : "";
      const publicNumber = same?.publicNumber || atIndex || generatePublicNumber();
      used.add(publicNumber);
      return { ...p, publicNumber };
    });
    const changed = result.map((p) => p.trackingNumber).join() !== previous.map((p) => p.trackingNumber).join();
    const first = result[0];
    const shipping = {
      carrier: String(carrier || "").trim().slice(0, 80),
      parcels: result,
      trackingNumbers: result.map((p) => p.trackingNumber),
      publicNumbers: result.map((p) => p.publicNumber),
      // Premier colis : champs simples lus par la liste des commandes et les anciens écrans.
      trackingNumber: first.trackingNumber,
      publicNumber: first.publicNumber,
      trackingUrl: `${SITE_URL}${trackingPagePath(first.publicNumber)}`,
    };
    await ref.update({
      shipping,
      status: order.status === "annulee" || order.status === "livree" ? order.status : "expediee",
      // Nouveaux numéros : les étapes recommencent.
      ...(changed ? { trackingStages: {}, trackingRank: 0 } : {}),
    });

    const messages = [];
    if (!trackingEnabled()) {
      messages.push("Suivi automatique des étapes inactif (clé 17TRACK absente).");
    } else {
      for (const p of result) {
        try {
          await registerTrackingNumber(p.trackingNumber, orderId);
        } catch (err) {
          console.error("Enregistrement 17TRACK :", err);
          messages.push(`Suivi automatique non activé pour ${p.trackingNumber} : ${err.message}`);
        }
      }
    }
    messages.unshift(`Suivi enregistré : ${result.map((p) => p.publicNumber).join(", ")}.`);
    messages.push(notify === false ? "Aucun e-mail envoyé au client." : OUTCOME[await notifyStage(orderId, "expediee", { manual: changed })]);

    return NextResponse.json({ message: messages.join(" "), shipping });
  } catch (err) {
    console.error("Suivi de commande :", err);
    return fail(err.message || "Une erreur est survenue.", 500);
  }
}
