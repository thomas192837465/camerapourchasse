import { NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/adminAuth";
import { adminDb } from "@/lib/firebaseAdmin";
import { notifyStage } from "@/lib/shippingNotify";
import { registerTrackingNumber, trackingEnabled } from "@/lib/track17";
import { TRACKING_STAGES } from "@/lib/trackingStages";
import { generatePublicNumber, trackingPagePath } from "@/lib/publicTracking";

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
    const { idToken, orderId, stage, trackingNumber, carrier } = await request.json();
    if (!(await verifyAdmin(idToken))) return fail("Accès réservé aux administrateurs.", 403);
    if (!/^[\w-]{1,100}$/.test(orderId || "")) return fail("Commande invalide.");

    const ref = adminDb().collection("orders").doc(orderId);
    const order = (await ref.get()).data();
    if (!order) return fail("Commande introuvable.", 404);

    if (stage) {
      if (!TRACKING_STAGES[stage]) return fail("Étape inconnue.");
      return NextResponse.json({ message: OUTCOME[await notifyStage(orderId, stage, { manual: true })] });
    }

    const number = String(trackingNumber || "").replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z0-9-]{5,50}$/.test(number)) return fail("Numéro de suivi invalide (5 à 50 lettres ou chiffres).");
    // Numéro WildTrail donné au client : créé une fois par commande, il reste valable si le numéro
    // du fournisseur change. Le lien de suivi mène à la page /suivi du site.
    const publicNumber = order.shipping?.publicNumber || generatePublicNumber();
    const changed = number !== order.shipping?.trackingNumber;
    const shipping = {
      carrier: String(carrier || "").trim().slice(0, 80),
      trackingNumber: number,
      publicNumber,
      trackingUrl: `${SITE_URL}${trackingPagePath(publicNumber)}`,
    };
    await ref.update({
      shipping,
      status: order.status === "annulee" || order.status === "livree" ? order.status : "expediee",
      // Nouveau numéro : les étapes recommencent.
      ...(changed ? { trackingStages: {}, trackingRank: 0 } : {}),
    });

    const messages = [];
    if (!trackingEnabled()) {
      messages.push("Suivi automatique inactif (clé 17TRACK absente) : utilisez les boutons d'étape.");
    } else {
      try {
        await registerTrackingNumber(number, orderId);
        messages.push("Suivi automatique activé.");
      } catch (err) {
        console.error("Enregistrement 17TRACK :", err);
        messages.push(`Suivi automatique non activé : ${err.message}`);
      }
    }
    messages.push(OUTCOME[await notifyStage(orderId, "expediee")]);

    return NextResponse.json({ message: messages.join(" "), shipping });
  } catch (err) {
    console.error("Suivi de commande :", err);
    return fail(err.message || "Une erreur est survenue.", 500);
  }
}
