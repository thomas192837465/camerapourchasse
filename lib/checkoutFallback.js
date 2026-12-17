// Paiement malgré une base Firestore saturée (quota quotidien du plan gratuit atteint).
//
// 1. Prix : lus en direct dans Firestore ; si la base ne répond pas, une copie de secours gardée
//    dans le cache de Next.js (sur Vercel, persistante entre les déploiements, rafraîchie au plus
//    toutes les 6 h) prend le relais. Le client paie le prix du catalogue tel qu'il était.
// 2. Commande : son contenu est aussi écrit dans le paiement Stripe (métadonnées). Si la base ne
//    peut pas l'enregistrer, Stripe la garde ; le webhook Stripe réessaie pendant 3 jours et la
//    commande apparaît dans l'admin dès que la base répond. En attendant, le client et la boutique
//    reçoivent quand même leurs e-mails.
import { unstable_cache } from "next/cache";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { db } from "./firebase";
import { getAllShopifyProductContent } from "./shopifyContent";
import { defaultContent } from "./defaults";

export function withTimeout(promise, ms = 8000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore indisponible (délai dépassé)")), ms)),
  ]);
}

const firstPhoto = (images) => {
  const img = (images || []).find((i) => i?.url && i.type !== "video");
  return img ? [{ url: img.url }] : [];
};

/** Garde seulement ce qu'il faut pour calculer un prix (la copie de secours reste petite). */
function slimCatalog(contentMap) {
  const out = {};
  for (const [id, c] of Object.entries(contentMap)) {
    if (!c?.shop) continue;
    out[id] = {
      shop: c.shop,
      categoryId: c.categoryId || "",
      customSlug: c.customSlug || "",
      hideQtyTiers: Boolean(c.hideQtyTiers),
      images: firstPhoto(c.images),
    };
  }
  return out;
}

function slimProduct(id, p) {
  return {
    id,
    name: p.name,
    slug: p.slug,
    price: Number(p.price),
    stock: Number(p.stock) || 0,
    hideQtyTiers: Boolean(p.hideQtyTiers),
    images: firstPhoto(p.images),
  };
}

function slimContent(data) {
  const c = { ...defaultContent, ...data };
  return {
    qtyTiersEnabled: c.qtyTiersEnabled,
    qtyTiers: c.qtyTiers || [],
    promoPopupCode: c.promoPopupCode,
    promoCodeValue: c.promoCodeValue,
  };
}

async function readContent() {
  const snap = await getDoc(doc(db, "settings", "content"));
  return slimContent(snap.exists() ? snap.data() : {});
}

/** Lecture en direct : catalogue, réglages, et seulement les produits du panier. */
async function readLive(productIds) {
  const [catalog, content, products] = await withTimeout(
    Promise.all([
      getAllShopifyProductContent(),
      readContent(),
      Promise.all(productIds.map((id) => getDoc(doc(db, "products", id)))),
    ])
  );
  return {
    catalog: slimCatalog(catalog),
    content,
    products: Object.fromEntries(
      products.filter((s) => s.exists() && s.data().status === "published").map((s) => [s.id, slimProduct(s.id, s.data())])
    ),
  };
}

/** Copie de secours : tout le catalogue publié. */
const backupCopy = unstable_cache(
  async () => {
    const [catalog, content, products] = await withTimeout(
      Promise.all([
        getAllShopifyProductContent(),
        readContent(),
        getDocs(query(collection(db, "products"), where("status", "==", "published"))),
      ]),
      15000
    );
    return {
      catalog: slimCatalog(catalog),
      content,
      products: Object.fromEntries(products.docs.map((d) => [d.id, slimProduct(d.id, d.data())])),
      savedAt: new Date().toISOString(),
    };
  },
  ["checkout-pricing-backup-v1"],
  { revalidate: 6 * 3600 }
);

/** { catalog, content, products, fromBackup } pour calculer le montant d'un panier. */
export async function getPricingSource(productIds = []) {
  try {
    const live = await readLive([...new Set(productIds)].slice(0, 30));
    backupCopy().catch(() => {}); // tient la copie de secours à jour (au plus une lecture complète / 6 h)
    return { ...live, fromBackup: false };
  } catch (err) {
    console.error("Firestore indisponible, prix lus dans la copie de secours :", err.message);
    return { ...(await backupCopy()), fromBackup: true };
  }
}

// ---------- Commande gardée dans le paiement Stripe ----------

const CUSTOMER_FIELDS = ["firstName", "lastName", "email", "phone", "address", "city", "postalCode", "country"];
const CHUNK = 490; // une valeur de métadonnée Stripe fait 500 caractères au plus (50 clés au plus)
const ITEM_KEYS = ["productId", "variantId", "name", "supplierVariant", "slug", "image", "variant", "qty", "price"];

/** Commande à créer après paiement → métadonnées Stripe. */
export function checkoutToMetadata(checkout) {
  const md = { amountCents: String(checkout.amountCents) };
  for (const f of CUSTOMER_FIELDS) md[`c_${f}`] = String(checkout.customer[f] || "").slice(0, 490);
  if (checkout.discount) md.discount = JSON.stringify(checkout.discount);
  if (checkout.userId) md.userId = checkout.userId;
  if (checkout.visitorId) md.visitorId = checkout.visitorId;

  const encode = (withImages) =>
    JSON.stringify(checkout.items.map((it) => ITEM_KEYS.map((k) => (k === "image" && !withImages ? "" : it[k] ?? ""))));
  let items = encode(true);
  if (Math.ceil(items.length / CHUNK) + Object.keys(md).length > 48) items = encode(false);
  for (let i = 0; i * CHUNK < items.length; i++) md[`items_${i}`] = items.slice(i * CHUNK, (i + 1) * CHUNK);
  return md;
}

/** Métadonnées Stripe → commande à créer (même forme que le document "checkouts"). */
export function checkoutFromMetadata(paymentIntent) {
  const md = paymentIntent?.metadata || {};
  if (!md.items_0 || !md.c_email) return null;
  let raw = "";
  for (let i = 0; md[`items_${i}`] !== undefined; i++) raw += md[`items_${i}`];
  const items = JSON.parse(raw).map((row) => {
    const it = Object.fromEntries(ITEM_KEYS.map((k, i) => [k, row[i]]));
    return { ...it, variantId: it.variantId || null, qty: Number(it.qty), price: Number(it.price) };
  });
  const customer = Object.fromEntries(CUSTOMER_FIELDS.map((f) => [f, md[`c_${f}`] || ""]));
  customer.name = `${customer.firstName} ${customer.lastName}`.trim();
  return {
    customer,
    items,
    discount: md.discount ? JSON.parse(md.discount) : null,
    amountCents: Number(md.amountCents),
    paymentIntentId: paymentIntent.id,
    userId: md.userId || null,
    visitorId: md.visitorId || null,
  };
}

/** Commande lisible (page de confirmation, e-mails) tirée du paiement, quand la base ne répond pas. */
export function orderFromIntent(paymentIntent) {
  const checkout = checkoutFromMetadata(paymentIntent);
  if (!checkout) return null;
  return {
    customer: checkout.customer,
    items: checkout.items,
    total: checkout.amountCents / 100,
    discount: checkout.discount,
    status: "nouvelle",
    shipping: { carrier: "", trackingNumber: "", trackingUrl: "" },
    source: "stripe",
  };
}
