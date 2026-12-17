// Transforme un paiement Stripe réussi en commande. Appelée par le webhook Stripe ET par la page de
// confirmation (selon ce qui arrive en premier) : elle peut être appelée plusieurs fois sans créer de
// doublon ni envoyer deux fois les e-mails.
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./firebaseAdmin";
import { redemptionRef } from "./promoRedemption";
import { sendEmail } from "./email";
import { getEmailBrand, newOrderNotificationEmail, orderConfirmationEmail } from "./orderEmails";
import { checkoutFromMetadata, orderFromIntent, withTimeout } from "./checkoutFallback";
import { stripe } from "./stripeServer";

const EMAIL_RETRY_AFTER_MS = 5 * 60 * 1000;

/**
 * @param {object} options.emailsIfDbDown  vrai pour le webhook : si la base ne répond pas, envoie quand même
 *   les e-mails (depuis les données du paiement) puis relance l'erreur pour que Stripe réessaie plus tard.
 * @returns {Promise<string|null>} l'identifiant de la commande, ou null si le paiement n'est pas valide.
 */
export async function finalizeOrder(paymentIntent, { emailsIfDbDown = false } = {}) {
  try {
    return await finalizeInDb(paymentIntent);
  } catch (err) {
    if (emailsIfDbDown) await sendEmailsFromPayment(paymentIntent).catch((e) => console.error("E-mails de secours :", e));
    throw err;
  }
}

async function finalizeInDb(paymentIntent) {
  const orderId = paymentIntent?.metadata?.orderId;
  if (!orderId || paymentIntent.status !== "succeeded") return null;

  const db = adminDb();
  const orderRef = db.collection("orders").doc(orderId);
  const checkoutRef = db.collection("checkouts").doc(orderId);

  const exists = await withTimeout(db.runTransaction(async (tx) => {
    const [orderSnap, checkoutSnap] = await Promise.all([tx.get(orderRef), tx.get(checkoutRef)]);
    if (orderSnap.exists) return true;

    // Document absent si la base était saturée au moment du paiement : la commande est dans Stripe.
    const checkout = checkoutSnap.data() || checkoutFromMetadata(paymentIntent);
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
      // E-mails déjà partis pendant la panne de la base : ne pas les renvoyer.
      ...(paymentIntent.metadata?.emailsSent === "1" ? { confirmationEmail: { status: "sent", at: Date.now() } } : {}),
    });
    tx.set(checkoutRef, { completedAt: FieldValue.serverTimestamp() }, { merge: true });
    if (checkout.discount) {
      tx.set(redemptionRef(db, checkout.customer.email, checkout.discount.code), { orderId, at: FieldValue.serverTimestamp() });
    }
    if (checkout.visitorId) {
      tx.set(db.collection("cartRecoveries").doc(checkout.visitorId), { recovered: true }, { merge: true });
    }
    return true;
  }), 10000);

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

/** Base indisponible : e-mails au client et à la boutique depuis les données du paiement Stripe (une seule fois). */
async function sendEmailsFromPayment(paymentIntent) {
  const orderId = paymentIntent?.metadata?.orderId;
  if (!orderId || paymentIntent.status !== "succeeded") return;
  // Relu chez Stripe : l'événement du webhook est une photo prise avant le premier envoi.
  const fresh = await stripe().paymentIntents.retrieve(paymentIntent.id);
  if (fresh.metadata?.emailsSent === "1") return;
  const order = orderFromIntent(fresh);
  if (!order || fresh.amount_received !== Math.round(order.total * 100)) return;

  const brand = await getEmailBrand();
  const result = await sendEmail({
    to: order.customer.email,
    replyTo: brand.contactEmail || undefined,
    ...orderConfirmationEmail(brand, orderId, order),
  });
  if (result.error) throw new Error(`E-mail de confirmation non envoyé pour la commande ${orderId}.`);
  await stripe().paymentIntents.update(fresh.id, { metadata: { emailsSent: "1" } });

  const seller = process.env.ORDER_NOTIFY_EMAIL || brand.contactEmail;
  if (seller && !result.skipped) {
    const mail = newOrderNotificationEmail(brand, orderId, order);
    await sendEmail({
      to: seller,
      replyTo: order.customer.email,
      ...mail,
      subject: `${mail.subject} (base saturée : la commande apparaîtra dans l'admin dès qu'elle répond)`,
    });
  }
}
