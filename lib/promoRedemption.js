// Code de bienvenue à usage unique par client : on mémorise (côté serveur uniquement) les couples
// e-mail + code déjà utilisés sur une commande payée.
import { createHash } from "node:crypto";
import { adminDb } from "./firebaseAdmin";

export function redemptionRef(db, email, code) {
  const id = createHash("sha256").update(`${email.trim().toLowerCase()}|${code}`).digest("hex");
  return db.collection("promoRedemptions").doc(id);
}

export async function codeAlreadyUsed(email, code) {
  return (await redemptionRef(adminDb(), email, code).get()).exists;
}
