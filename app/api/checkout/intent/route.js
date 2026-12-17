import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { CheckoutError, quoteCart } from "@/lib/pricing";
import { adminDb } from "@/lib/firebaseAdmin";
import { verifyUser } from "@/lib/adminAuth";
import { codeAlreadyUsed } from "@/lib/promoRedemption";
import { stripe } from "@/lib/stripeServer";
import { checkoutToMetadata, withTimeout } from "@/lib/checkoutFallback";

const FIELDS = ["firstName", "lastName", "email", "phone", "address", "city", "postalCode", "country"];

function readCustomer(input) {
  const customer = {};
  for (const field of FIELDS) {
    const value = String(input?.[field] ?? "").trim().slice(0, 200);
    if (!value) throw new CheckoutError("Merci de remplir toutes vos coordonnées, dont votre prénom et votre nom.");
    customer[field] = value;
  }
  // Nom complet : celui utilisé par l'admin, les e-mails et l'adresse à coller chez le fournisseur.
  customer.name = `${customer.firstName} ${customer.lastName}`;
  if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(customer.email)) throw new CheckoutError("Adresse e-mail invalide.");
  customer.email = customer.email.toLowerCase();
  return customer;
}

// Prépare le paiement : recalcule le montant, crée le PaymentIntent Stripe et mémorise la commande à
// créer une fois le paiement réussi. La commande elle-même n'existe qu'après paiement.
export async function POST(request) {
  try {
    const body = await request.json();
    const customer = readCustomer(body.customer);
    const quote = await quoteCart({ lines: body.lines, code: body.code });

    // Base saturée : on ne bloque pas un paiement pour vérifier un code de bienvenue.
    const used = quote.discount
      ? await withTimeout(codeAlreadyUsed(customer.email, quote.discount.code), 5000).catch(() => false)
      : false;
    if (used) {
      return NextResponse.json(
        { error: "Ce code a déjà été utilisé avec cette adresse e-mail. Retirez-le pour continuer.", codeUsed: true },
        { status: 400 }
      );
    }
    // Le prix a changé depuis l'affichage : on ne prélève jamais un montant que le client n'a pas vu.
    if (quote.amountCents !== body.expectedAmount) {
      return NextResponse.json({ error: "Le montant a été mis à jour, vérifiez puis payez à nouveau.", quote }, { status: 409 });
    }

    // Client connecté : la commande apparaît dans « Mon compte ». Un échec ne bloque pas le paiement.
    const userId = await verifyUser(body.idToken).catch(() => null);

    const db = adminDb();
    const orderRef = db.collection("orders").doc();
    const checkout = {
      customer,
      items: quote.items.map(({ lineCents, fullPrice, ...item }) => item),
      discount: quote.discount,
      amountCents: quote.amountCents,
      userId,
      visitorId: /^[\w-]{1,100}$/.test(body.visitorId || "") ? body.visitorId : null,
    };
    const intent = await stripe().paymentIntents.create({
      amount: quote.amountCents,
      currency: "eur",
      automatic_payment_methods: { enabled: true },
      description: `Commande WildTrail ${orderRef.id}`,
      // La commande est aussi gardée dans le paiement : elle survit à une base saturée.
      metadata: { orderId: orderRef.id, ...checkoutToMetadata(checkout) },
      shipping: {
        name: customer.name,
        phone: customer.phone,
        address: { line1: customer.address, city: customer.city, postal_code: customer.postalCode },
      },
    });

    try {
      await withTimeout(
        db.collection("checkouts").doc(orderRef.id).set({ ...checkout, paymentIntentId: intent.id, createdAt: FieldValue.serverTimestamp() }),
        6000
      );
    } catch (err) {
      // Le paiement reste possible : la commande sera créée depuis les données du paiement Stripe.
      console.error("Commande préparée gardée seulement dans Stripe (base indisponible) :", err.message);
    }

    return NextResponse.json({ clientSecret: intent.client_secret, orderId: orderRef.id });
  } catch (err) {
    if (err instanceof CheckoutError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("Échec de la préparation du paiement :", err);
    return NextResponse.json({ error: "Le paiement est momentanément indisponible. Réessayez." }, { status: 500 });
  }
}
