import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { CheckoutError, quoteCart } from "@/lib/pricing";
import { adminDb } from "@/lib/firebaseAdmin";
import { verifyUser } from "@/lib/adminAuth";
import { codeAlreadyUsed } from "@/lib/promoRedemption";
import { stripe } from "@/lib/stripeServer";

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

    if (quote.discount && (await codeAlreadyUsed(customer.email, quote.discount.code))) {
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
    const intent = await stripe().paymentIntents.create({
      amount: quote.amountCents,
      currency: "eur",
      automatic_payment_methods: { enabled: true },
      description: `Commande WildTrail ${orderRef.id}`,
      metadata: { orderId: orderRef.id },
      shipping: {
        name: customer.name,
        phone: customer.phone,
        address: { line1: customer.address, city: customer.city, postal_code: customer.postalCode },
      },
    });

    await db
      .collection("checkouts")
      .doc(orderRef.id)
      .set({
        customer,
        items: quote.items.map(({ lineCents, fullPrice, ...item }) => item),
        discount: quote.discount,
        amountCents: quote.amountCents,
        paymentIntentId: intent.id,
        userId,
        visitorId: /^[\w-]{1,100}$/.test(body.visitorId || "") ? body.visitorId : null,
        createdAt: FieldValue.serverTimestamp(),
      });

    return NextResponse.json({ clientSecret: intent.client_secret, orderId: orderRef.id });
  } catch (err) {
    if (err instanceof CheckoutError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("Échec de la préparation du paiement :", err);
    return NextResponse.json({ error: "Le paiement est momentanément indisponible. Réessayez." }, { status: 500 });
  }
}
