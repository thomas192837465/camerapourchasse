// Client Stripe côté serveur (clé secrète : STRIPE_SECRET_KEY, jamais exposée au navigateur).
import Stripe from "stripe";

let client = null;

export function stripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY manquante.");
  if (!client) client = new Stripe(process.env.STRIPE_SECRET_KEY);
  return client;
}

export const stripeEnabled = () => Boolean(process.env.STRIPE_SECRET_KEY);
