// Envoie au client l'e-mail d'une étape de livraison, une seule fois par étape.
import { adminDb } from "./firebaseAdmin";
import { sendEmail } from "./email";
import { getEmailBrand, trackingEmail } from "./orderEmails";
import { TRACKING_STAGES } from "./trackingStages";

const RETRY_AFTER_MS = 5 * 60 * 1000;

/**
 * @param {object} options `manual` : demandé par le vendeur, donc renvoyé même si déjà envoyé.
 * @returns {Promise<"sent"|"skipped"|"ignored">} lève une erreur si l'envoi échoue.
 */
export async function notifyStage(orderId, stage, { manual = false } = {}) {
  const info = TRACKING_STAGES[stage];
  if (!info) return "ignored";
  const db = adminDb();
  const ref = db.collection("orders").doc(orderId);

  // Réserve l'envoi pour que deux notifications simultanées ne donnent qu'un e-mail.
  const order = await db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data?.customer?.email || data.status === "annulee") return null;
    if (!manual) {
      const previous = data.trackingStages?.[stage];
      if (previous?.status === "sent") return null;
      if (previous?.status === "sending" && Date.now() - previous.at < RETRY_AFTER_MS) return null;
      if (info.rank < (data.trackingRank || 0)) return null;
    }
    tx.update(ref, { [`trackingStages.${stage}`]: { status: "sending", at: Date.now() } });
    return data;
  });
  if (!order) return "ignored";

  const brand = await getEmailBrand();
  const result = await sendEmail({
    to: order.customer.email,
    replyTo: brand.contactEmail || undefined,
    ...trackingEmail(brand, orderId, order, info),
  });
  const status = result.error ? "failed" : result.skipped ? "skipped" : "sent";

  const update = { [`trackingStages.${stage}`]: { status, at: Date.now() } };
  if (status === "sent") {
    update.trackingRank = Math.max(info.rank, order.trackingRank || 0);
    update.status = stage === "livree" || order.status === "livree" ? "livree" : "expediee";
  }
  await ref.update(update);

  if (status === "failed") throw new Error("L'e-mail n'a pas pu être envoyé.");
  return status;
}
