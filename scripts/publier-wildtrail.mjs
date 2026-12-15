// Met en ligne la refonte WildTrail (surplus militaire, chasse, outdoor) dans Firestore.
//
// Ce qu'il envoie, depuis les fichiers de la démo locale (non versionnés) :
//   - settings/content et settings/navigation : textes, bannières, menu par familles, paliers de lots,
//     livraison offerte sans minimum (freeShippingThreshold = 0) ;
//   - settings/seo : description par défaut du site (n'évoque plus seulement les caméras) ;
//   - categories : la nouvelle arborescence + textes SEO ; les catégories caméras existantes passent
//     sous « Optique & caméras » ; les anciens rayons masqués restent masqués ;
//   - products : les 71 produits (contenu de fiche dans le champ `content`), passés en « published ».
//     Le prix d'achat et le lien fournisseur ne sont JAMAIS envoyés (un produit publié est lisible
//     par tout le monde dans la base) ;
//   - posts : les 100 articles du blog. Les 23 articles caméras déjà en ligne ne sont pas touchés.
//
// Par défaut il ne fait que LIRE et afficher ce qu'il ferait. Il écrit seulement avec --go,
// après avoir sauvegardé l'état actuel des documents concernés dans .sauvegarde-publication-*.json.
//
// Utilisation (le mot de passe admin est tapé par Owen, jamais stocké) :
//   ADMIN_EMAIL=... ADMIN_PASSWORD=... node --env-file=.env.local scripts/publier-wildtrail.mjs          (simulation)
//   ADMIN_EMAIL=... ADMIN_PASSWORD=... node --env-file=.env.local scripts/publier-wildtrail.mjs --go     (envoi)

import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { getFirestore, doc, getDoc, getDocs, collection, writeBatch, serverTimestamp, deleteField } from "firebase/firestore";

const GO = process.argv.includes("--go");
const ROOT = process.cwd();
const readJson = (p) => JSON.parse(readFileSync(path.join(ROOT, p), "utf8"));

function fail(msg) {
  console.error(`\n❌ ${msg}\n`);
  process.exit(1);
}

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
if (!firebaseConfig.apiKey || !firebaseConfig.projectId) fail("Variables NEXT_PUBLIC_FIREBASE_* manquantes : lancez avec --env-file=.env.local");
if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) fail("ADMIN_EMAIL et ADMIN_PASSWORD sont nécessaires (compte admin du site).");

// ─── Données locales ─────────────────────────────────────────────────────────────────────────
const settingsLocal = readJson(".local-demo-settings.json");
const categoriesLocal = readJson(".local-demo-categories.json");
const productsLocal = readJson(".local-demo-products.json");
const postsLocal = readdirSync(path.join(ROOT, ".local-demo-posts"))
  .filter((f) => f.endsWith(".json"))
  .map((f) => readJson(path.join(".local-demo-posts", f)));
const maybe = (p) => (existsSync(path.join(ROOT, p)) ? readJson(p) : null);

const SEO_DESCRIPTION =
  "WildTrail, boutique de surplus militaire, chasse et outdoor : vestes, treillis, rangers, équipement tactique, survie, bivouac, camouflage et optique. Livraison offerte.";

// Firestore refuse les valeurs undefined : on les retire.
const clean = (o) => JSON.parse(JSON.stringify(o));

// ─── Connexion ───────────────────────────────────────────────────────────────────────────────
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
try {
  await signInWithEmailAndPassword(auth, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
} catch (e) {
  fail(`Connexion admin refusée : ${e.code || e.message}`);
}
console.log(`Connecté en admin. Mode : ${GO ? "ENVOI" : "simulation (rien n'est écrit)"}\n`);

// ─── Lecture de l'état actuel (et sauvegarde) ────────────────────────────────────────────────
const snapData = async (col, id) => {
  const s = await getDoc(doc(db, col, id));
  return s.exists() ? s.data() : null;
};
const backup = { date: new Date().toISOString(), settings: {}, categories: {}, products: {}, posts: {} };
for (const k of ["content", "navigation", "seo"]) backup.settings[k] = await snapData("settings", k);
const catSnap = await getDocs(collection(db, "categories"));
const prodCats = catSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
for (const c of prodCats) backup.categories[c.id] = c;
for (const p of productsLocal) backup.products[p.id] = await snapData("products", p.id);
for (const p of postsLocal) backup.posts[p.slug] = await snapData("posts", p.slug);

// ─── Plan d'écriture ─────────────────────────────────────────────────────────────────────────
const writes = []; // { col, id, data, label }

// Réglages
writes.push({ col: "settings", id: "content", data: { ...settingsLocal.content, freeShippingThreshold: 0 }, label: "réglages : contenu" });
if (settingsLocal.navigation) writes.push({ col: "settings", id: "navigation", data: settingsLocal.navigation, label: "réglages : navigation" });
writes.push({ col: "settings", id: "seo", data: { defaultMetaDescription: SEO_DESCRIPTION, favicon: "" }, label: "réglages : SEO" });

// Catégories
const bySlug = new Map(prodCats.map((c) => [c.slug, c]));
const demoSlugs = new Set(categoriesLocal.map((c) => c.slug));
for (const c of categoriesLocal) {
  const extra = maybe(path.join(".local-demo-category-content", `${c.slug}.json`)) || {};
  const { id: _demoId, ...rest } = c;
  const data = { ...rest, blocks: extra.blocks || c.blocks || [], seo: { ...(c.seo || {}), ...(extra.seo || {}) } };
  const existing = bySlug.get(c.slug);
  writes.push({ col: "categories", id: existing ? existing.id : c.slug, data, label: `catégorie ${c.slug}${existing ? " (remplace l'existante)" : ""}` });
}
for (const c of prodCats) {
  if (demoSlugs.has(c.slug)) continue;
  const name = c.name || "";
  const isCam = /^(caméra de chasse|accessoires pour caméra|vision de nuit)/i.test(name);
  if (isCam) {
    const parentId = /^caméra de chasse /i.test(name) ? "cameras-de-chasse" : /^vision de nuit/i.test(name) ? "jumelles" : "optique-cameras";
    writes.push({ col: "categories", id: c.id, data: { parentId, visible: true, showInNav: true }, label: `catégorie caméras ${c.slug} → sous ${parentId}` });
  } else if (c.visible !== false || c.showInNav !== false) {
    writes.push({ col: "categories", id: c.id, data: { visible: false, showInNav: false }, label: `ancien rayon ${c.slug} masqué` });
  }
}

// Produits
for (const p of productsLocal) {
  // eslint-disable-next-line no-unused-vars
  const { id, costPrice, supplierLink, rating, ...rest } = p;
  const content = maybe(path.join(".local-demo-product-content", `${p.slug}.json`));
  const data = { ...rest, status: "published", updatedAt: serverTimestamp() };
  if (content) data.content = content;
  if (!backup.products[id]) data.createdAt = serverTimestamp();
  // Si le brouillon en base contient déjà ces champs, ils sont effacés avant la publication.
  const purge = ["costPrice", "supplierLink"].filter((k) => backup.products[id] && k in backup.products[id]);
  writes.push({ col: "products", id, data, purge, label: `produit ${p.slug}${backup.products[id] ? "" : " (nouveau)"}` });
}

// Articles
for (const p of postsLocal) {
  // eslint-disable-next-line no-unused-vars
  const { id, ...rest } = p;
  const data = { ...rest, updatedAt: serverTimestamp() };
  if (!backup.posts[p.slug]) data.createdAt = serverTimestamp();
  writes.push({ col: "posts", id: p.slug, data, label: `article ${p.slug}` });
}

// ─── Contrôles avant envoi ───────────────────────────────────────────────────────────────────
const leaks = writes.filter((w) => /aliexpress|ali-100|costPrice|supplierLink/i.test(JSON.stringify(w.data)) || /^ali-/i.test(w.id));
if (leaks.length) fail(`Données fournisseur détectées dans : ${leaks.map((w) => w.label).join(", ")}`);
const purged = writes.filter((w) => w.purge?.length).length;
if (purged) console.log(`Prix d'achat / lien fournisseur effacés de ${purged} brouillons existants avant publication.`);
const count = (col) => writes.filter((w) => w.col === col).length;
console.log(`Réglages : ${count("settings")} · Catégories : ${count("categories")} · Produits : ${count("products")} · Articles : ${count("posts")}`);
console.log(`Total : ${writes.length} documents\n`);
for (const w of writes.filter((w) => w.col !== "products" && w.col !== "posts")) console.log(`  - ${w.label}`);

if (!GO) {
  console.log("\nSimulation terminée. Relancez avec --go pour envoyer.");
  process.exit(0);
}

// ─── Envoi ───────────────────────────────────────────────────────────────────────────────────
const backupFile = `.sauvegarde-publication-${backup.date.replace(/[:.]/g, "-")}.json`;
writeFileSync(path.join(ROOT, backupFile), JSON.stringify(backup, null, 1));
console.log(`\nSauvegarde de l'état actuel : ${backupFile}`);

for (let i = 0; i < writes.length; i += 400) {
  const batch = writeBatch(db);
  for (const w of writes.slice(i, i + 400)) {
    const { updatedAt, createdAt, ...rest } = w.data;
    const data = clean(rest);
    if (updatedAt) data.updatedAt = updatedAt;
    if (createdAt) data.createdAt = createdAt;
    for (const k of w.purge || []) data[k] = deleteField();
    batch.set(doc(db, w.col, w.id), data, { merge: true });
  }
  await batch.commit();
  console.log(`  ${Math.min(i + 400, writes.length)} / ${writes.length} envoyés`);
}
console.log("\n✅ Publication terminée dans la base. Le site en ligne se met à jour en une minute environ.");
process.exit(0);
