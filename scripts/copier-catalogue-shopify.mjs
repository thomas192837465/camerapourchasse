// Copie le nom, la description, les prix et les variantes de Shopify dans Firestore
// (champ "shop" de shopifyProductContent/{id}) pour que le site n'ait plus besoin de Shopify.
// Aucune autre donnée des fiches (photos, FAQ, avis, SEO...) n'est touchée.
//
//   node --env-file=.env.local scripts/copier-catalogue-shopify.mjs --essai   (n'écrit rien)
//   node --env-file=.env.local scripts/copier-catalogue-shopify.mjs           (fiches pas encore copiées)
//   node --env-file=.env.local scripts/copier-catalogue-shopify.mjs --ecraser (recopie tout)
//
// Attention : --ecraser remplace aussi les prix/noms modifiés depuis dans l'admin du site.
// Nécessite firebase-service-account.json à la racine du projet (jamais committé).
import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const essai = process.argv.includes("--essai");
const ecraser = process.argv.includes("--ecraser");
const { SHOPIFY_STORE_DOMAIN: domaine, SHOPIFY_STOREFRONT_TOKEN: jeton } = process.env;
if (!domaine || !jeton) throw new Error("SHOPIFY_STORE_DOMAIN / SHOPIFY_STOREFRONT_TOKEN manquants.");

const res = await fetch(`https://${domaine}/api/2026-07/graphql.json`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "Shopify-Storefront-Private-Token": jeton },
  body: JSON.stringify({
    query: `{ products(first: 100) { pageInfo { hasNextPage } nodes {
      id title handle description availableForSale
      variants(first: 100) { nodes { id title availableForSale price { amount } compareAtPrice { amount } } }
    } } }`,
  }),
});
const json = await res.json();
if (json.errors) throw new Error(json.errors.map((e) => e.message).join(", "));
if (json.data.products.pageInfo.hasNextPage) throw new Error("Plus de 100 produits : paginer avant de copier.");

initializeApp({ credential: cert(JSON.parse(readFileSync("firebase-service-account.json", "utf8"))) });
const db = getFirestore();

for (const [position, p] of json.data.products.nodes.entries()) {
  const ref = db.collection("shopifyProductContent").doc(p.id.split("/").pop());
  const snap = await ref.get();
  if (snap.data()?.shop && !ecraser) {
    console.log(`déjà copié, laissé tel quel : ${p.title}`);
    continue;
  }
  const shop = {
    title: p.title,
    handle: p.handle,
    description: p.description || "",
    position,
    variants: p.variants.nodes.map((v) => ({
      id: v.id,
      title: v.title,
      price: Number(v.price.amount),
      compareAtPrice: Number(v.compareAtPrice?.amount) || 0,
      availableForSale: v.availableForSale,
    })),
  };
  const prix = shop.variants.map((v) => `${v.title === "Default Title" ? "" : v.title + " "}${v.price} €`).join(", ");
  console.log(`${essai ? "[essai] " : ""}${snap.exists ? "mise à jour" : "nouvelle fiche"} : ${p.title} — ${prix}`);
  // update/set avec merge : seul le champ "shop" est écrit.
  if (!essai) await ref.set({ shop }, { merge: true });
}
process.exit(0);
