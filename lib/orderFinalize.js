// Transforme un paiement Stripe réussi en commande. Appelée par le webhook Stripe ET par la page de
// confirmation (selon ce qui arrive en premier) : elle peut être appelée plusieurs fois sans créer de
// doublon ni envoyer deux fois les e-mails.
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./firebaseAdmin";
import { redemptionRef } from "./promoRedemption";
import { sendEmail } from "./email";
import { getEmailBrand, newOrderNotificationEmail, orderConfirmationEmail } from "./orderEmails";

const EMAIL_RETRY_AFTER_MS = 5 * 60 * 1000;

/** @returns {Promise<string|null>} l'identifiant de la commande, ou null si le paiement n'est pas valide. */
export async function finalizeOrder(paymentIntent) {
  const orderId = paymentIntent?.metadata?.orderId;
  if (!orderId || paymentIntent.status !== "succeeded") return null;

  const db = adminDb();
  const orderRef = db.collection("orders").doc(orderId);
  const checkoutRef = db.collection("checkouts").doc(orderId);

  const exists = await db.runTransaction(async (tx) => {
    const [orderSnap, checkoutSnap] = await Promise.all([tx.get(orderRef), tx.get(checkoutRef)]);
    if (orderSnap.exists) return true;

    const checkout = checkoutSnap.data();
    if (
      !checkout ||
      checkout.paymentIntentId !== paymentIntent.id ||
      paymentIntent.currency !== "eur" ||
      paymentIntent.amount_received !== checkout.amountCents
    ) {
      console.error(`Paiement ${paymentIntent.id} sans commande préparée correspondante.`);
      return false;
    }

    tx.set(orderRef, {
      customer: checkout.customer,
      items: checkout.items,
      total: checkout.amountCents / 100,
      discount: checkout.discount || null,
      status: "nouvelle",
      shipping: { carrier: "", trackingNumber: "", trackingUrl: "" },
      shopifyOrderId: null,
      source: "stripe",
      payment: { provider: "stripe", paymentIntentId: paymentIntent.id },
      userId: checkout.userId || null,
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.update(checkoutRef, { completedAt: FieldValue.serverTimestamp() });
    if (checkout.discount) {
      tx.set(redemptionRef(db, checkout.customer.email, checkout.discount.code), { orderId, at: FieldValue.serverTimestamp() });
    }
    if (checkout.visitorId) {
      tx.set(db.collection("cartRecoveries").doc(checkout.visitorId), { recovered: true }, { merge: true });
    }
    return true;
  });

  if (!exists) return null;
  await sendOrderEmails(db, orderRef, orderId);
  return orderId;
}

async function sendOrderEmails(db, orderRef, orderId) {
  // Réserve l'envoi pour que deux appels simultanés n'envoient pas deux e-mails.
  const order = await db.runTransaction(async (tx) => {
    const data = (await tx.get(orderRef)).data();
    if (!data || data.source !== "stripe") return null;
    const { status, at } = data.confirmationEmail || {};
    if (status === "sent" || status === "skipped") return null;
    if (status === "sending" && Date.now() - at < EMAIL_RETRY_AFTER_MS) return null;
    tx.update(orderRef, { confirmationEmail: { status: "sending", at: Date.now() } });
    return data;
  });
  if (!order) return;

  const brand = await getEmailBrand();
  const result = await sendEmail({
    to: order.customer.email,
    replyTo: brand.contactEmail || undefined,
    ...orderConfirmationEmail(brand, orderId, order),
  });
  const status = result.error ? "failed" : result.skipped ? "skipped" : "sent";
  await orderRef.update({ confirmationEmail: { status, at: Date.now() } });

  const seller = process.env.ORDER_NOTIFY_EMAIL || brand.contactEmail;
  if (seller && status === "sent") {
    await sendEmail({ to: seller, replyTo: order.customer.email, ...newOrderNotificationEmail(brand, orderId, order) });
  }
  // Une erreur remontée au webhook fait réessayer Stripe, donc renvoyer l'e-mail plus tard.
  if (status === "failed") throw new Error(`E-mail de confirmation non envoyé pour la commande ${orderId}.`);
}
