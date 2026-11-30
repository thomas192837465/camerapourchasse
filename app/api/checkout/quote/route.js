import { NextResponse } from "next/server";
import { CheckoutError, quoteCart } from "@/lib/pricing";

// Montant exact de la commande, affiché sur la page de paiement avant de payer.
export async function POST(request) {
  try {
    const { lines, code } = await request.json();
    return NextResponse.json({ quote: await quoteCart({ lines, code }) });
  } catch (err) {
    if (err instanceof CheckoutError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("Échec du calcul du panier :", err);
    return NextResponse.json({ error: "Impossible de calculer votre commande. Réessayez." }, { status: 500 });
  }
}
