import { NextResponse } from "next/server";
import { stripe } from "@/lib/stripeServer";
import { finalizeOrder } from "@/lib/orderFinalize";

// Stripe appelle cette adresse quand un paiement réussit, même si le client a fermé son navigateur.
// À déclarer dans le tableau de bord Stripe (événement payment_intent.succeeded).
export async function POST(request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook non configuré." }, { status: 503 });

  let event;
  try {
    // La signature se vérifie sur le corps brut de la requête.
    event = stripe().webhooks.constructEvent(await request.text(), request.headers.get("stripe-signature"), secret);
  } catch {
    return NextResponse.json({ error: "Signature invalide." }, { status: 400 });
  }

  try {
    if (event.type === "payment_intent.succeeded") await finalizeOrder(event.data.object);
    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Webhook Stripe :", err);
    return NextResponse.json({ error: "Traitement à réessayer." }, { status: 500 });
  }
}
