// Rentabilité : ventes ajoutées au tableau de bord, frais Stripe, coût d'achat AliExpress.
// Tout passe par le compte de service (collections profitSales, aliexpressOrders, profitConfig) :
// aucune règle Firestore ne les ouvre, donc seul le serveur y accède.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { adminDb } from "./firebaseAdmin";
import { stripe } from "./stripeServer";
import { normalizeCountry } from "./countries";
import { bestMatch } from "./addressMatch";
import { itemKey, matchAll } from "./itemMatch";
import { round2 } from "./profitStats";

const SALES = "profitSales";
const ALI = "aliexpressOrders";

const millis = (ts) => (ts?.toMillis ? ts.toMillis() : Number(ts) || 0);

/* ------------------------------ frais Stripe ------------------------------ */

/** Frais réellement prélevés par Stripe sur ce paiement (carte, PayPal... tous passent par Stripe). */
export async function fetchStripeFees(paymentIntentId) {
  const intent = await stripe().paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge.balance_transaction"] });
  const charge = intent.latest_charge;
  const bt = charge && typeof charge === "object" ? charge.balance_transaction : null;
  if (!bt || typeof bt !== "object") {
    // Certains moyens de paiement n'ont pas encore de frais définitifs juste après le paiement.
    return { source: "stripe", pending: true, fee: 0, net: 0, fetchedAt: Date.now() };
  }
  if (bt.currency !== "eur") {
    return { source: "stripe", error: `Frais en ${bt.currency.toUpperCase()} : à saisir à la main.`, fee: 0, net: 0, fetchedAt: Date.now() };
  }
  return {
    source: "stripe",
    fee: round2(bt.fee / 100),
    net: round2(bt.net / 100),
    method: charge.payment_method_details?.type || "",
    refunded: round2((charge.amount_refunded || 0) / 100),
    fetchedAt: Date.now(),
  };
}

/* ------------------------------- rayons -------------------------------- */

async function categoryLookup(items) {
  const db = adminDb();
  const [catSnap, contentSnap] = await Promise.all([db.collection("categories").get(), db.collection("shopifyProductContent").get()]);
  const names = new Map(catSnap.docs.map((d) => [d.data().slug, d.data().name]));
  const content = new Map(contentSnap.docs.map((d) => [d.id, d.data()]));
  const native = new Map();
  for (const item of items) {
    if (content.has(String(item.productId)) || !item.productId) continue;
    const snap = await db.collection("products").doc(String(item.productId)).get().catch(() => null);
    if (snap?.exists) native.set(String(item.productId), snap.data());
  }
  return (productId) => {
    const doc = content.get(String(productId)) || native.get(String(productId));
    const slug = doc?.categoryId && doc.categoryId !== "aucune" ? doc.categoryId : "";
    return { categoryId: slug, categoryName: slug ? names.get(slug) || slug : "Sans catégorie" };
  };
}

/* --------------------------- fabrication d'une vente --------------------------- */

const CANCELLED = /cancel|closed|refund|annul/i;

/**
 * Commande AliExpress ramenée en euros. Si tu as indiqué le montant réellement débité (eurTotal), tous les
 * montants (articles, livraison, taxes, remises) sont convertis dans les mêmes proportions.
 */
function inEuros(order) {
  const eur = Number(order.eurTotal) || 0;
  const total = Number(order.total) || 0;
  if (!(eur > 0 && total > 0)) return order;
  const k = eur / total;
  return {
    ...order,
    currency: "EUR",
    total: round2(eur),
    itemsTotal: round2((Number(order.itemsTotal) || 0) * k),
    shipping: round2((Number(order.shipping) || 0) * k),
    tax: round2((Number(order.tax) || 0) * k),
    items: (order.items || []).map((i) => ({ ...i, price: (Number(i.price) || 0) * k })),
  };
}

const loadItemMap = async () => (await adminDb().collection("profitConfig").doc("itemMap").get()).data()?.map || {};

/**
 * Coût d'achat d'une vente, à partir des commandes AliExpress liées : total, et part de chaque ligne vendue.
 * Les frais d'une commande AliExpress (livraison, taxes, remises) sont répartis entre ses articles au prorata
 * de leur prix ; chaque article est ensuite rattaché à la ligne de vente correspondante (voir lib/itemMatch.js).
 */
async function costFor(orderId, lines = []) {
  const snap = await adminDb().collection(ALI).where("matchedOrderId", "==", orderId).get();
  const used = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((o) => !CANCELLED.test(o.status || "")).map(inEuros);
  const none = { cost: null, lineCosts: lines.map(() => null), unassigned: [] };
  if (!used.length) return none;

  const sum = (key) => round2(used.reduce((n, o) => n + (Number(o[key]) || 0), 0));
  const total = sum("total");
  const product = sum("itemsTotal");
  const shipping = sum("shipping");
  const taxes = sum("tax");
  const cost = {
    source: "aliexpress",
    aliOrderIds: used.map((o) => o.id),
    total,
    product,
    shipping,
    taxes,
    // Remises et frais divers : ce qui sépare le total payé de la somme des lignes.
    other: round2(total - product - shipping - taxes),
    currencyWarning: used.some((o) => o.currency && o.currency !== "EUR") ? "Une commande AliExpress n'est pas en euros : indique ci-dessous le montant réellement débité." : "",
  };

  const items = [];
  for (const o of used) {
    const list = o.items || [];
    const base = list.reduce((n, i) => n + (Number(i.price) || 0) * (Number(i.qty) || 1), 0);
    const extra = (Number(o.total) || 0) - base;
    for (const it of list) {
      const line = (Number(it.price) || 0) * (Number(it.qty) || 1);
      const share = base > 0 ? line / base : 1 / list.length;
      items.push({ key: itemKey(it), itemId: it.itemId || "", title: it.title, qty: it.qty, cost: round2(line + extra * share), aliOrderId: o.id });
    }
    if (!list.length) items.push({ key: "", itemId: "", title: "Commande sans détail d'articles", qty: 1, cost: round2(o.total), aliOrderId: o.id });
  }

  const assigned = matchAll(items, lines, await loadItemMap());
  const lineCosts = lines.map(() => null);
  const unassigned = [];
  items.forEach((it, n) => {
    if (assigned[n] >= 0) lineCosts[assigned[n]] = round2((lineCosts[assigned[n]] || 0) + it.cost);
    else unassigned.push(it);
  });
  return { cost, lineCosts, unassigned };
}

const NO_COST = { source: "none", total: 0, product: 0, shipping: 0, taxes: 0, other: 0, aliOrderIds: [] };

export async function buildSale(orderId) {
  const db = adminDb();
  const order = (await db.collection("orders").doc(orderId).get()).data();
  if (!order) throw new Error("Commande introuvable.");

  const items = order.items || [];
  const lookup = await categoryLookup(items);
  const country = normalizeCountry(order.customer?.country);

  let stripeFees = { source: "none", fee: 0, net: 0 };
  const intentId = order.payment?.paymentIntentId;
  if (intentId) {
    stripeFees = await fetchStripeFees(intentId).catch((err) => ({
      source: "stripe",
      error: `Frais Stripe indisponibles : ${err.message}`,
      fee: 0,
      net: 0,
    }));
  }

  return {
    orderId,
    orderedAt: millis(order.createdAt),
    customerName: order.customer?.name || "",
    country: country.code,
    countryLabel: country.label,
    revenue: round2(order.total),
    refunded: stripeFees.refunded || 0,
    orderSource: order.source || "site",
    stripe: stripeFees,
    ...(await withCost(
      items.map((it) => ({ productId: String(it.productId || ""), name: it.name, qty: Number(it.qty) || 1, price: Number(it.price) || 0, ...lookup(it.productId) })),
      orderId
    )),
  };
}

/** Lignes de vente + coût d'achat (total et par ligne) prêts à être enregistrés. */
async function withCost(lines, orderId) {
  const info = await costFor(orderId, lines);
  return {
    lines: lines.map((l, i) => ({ ...l, cost: info.lineCosts[i] })),
    cost: info.cost || NO_COST,
    unassigned: info.unassigned,
  };
}

export async function addSale(orderId) {
  const ref = adminDb().collection(SALES).doc(orderId);
  if ((await ref.get()).exists) throw new Error("Cette vente est déjà dans le tableau de bord.");
  const sale = await buildSale(orderId);
  await ref.set({ ...sale, addedAt: Date.now() });
  // Commandes AliExpress déjà importées mais pas encore rapprochées : on tente maintenant.
  if (sale.cost.source === "none") await relinkAliExpress();
  return (await ref.get()).data();
}

export async function refreshSale(orderId) {
  const ref = adminDb().collection(SALES).doc(orderId);
  const current = (await ref.get()).data();
  if (!current) throw new Error("Vente introuvable.");
  const fresh = await buildSale(orderId);
  await ref.set({
    ...fresh,
    addedAt: current.addedAt,
    // Un coût saisi à la main n'est jamais écrasé ; les frais Stripe saisis à la main non plus.
    ...(current.cost?.source === "manual"
      ? { cost: current.cost, lines: fresh.lines.map((l) => ({ ...l, cost: null })), unassigned: [] }
      : {}),
    stripe: current.stripe?.source === "manual" ? current.stripe : fresh.stripe,
  });
}

/** Coût saisi à la main (remplace celui d'AliExpress tant qu'on ne le rétablit pas). */
export async function setManualCost(orderId, input) {
  const n = (v) => round2(Math.max(0, Number(String(v).replace(",", ".")) || 0));
  const product = n(input.product);
  const shipping = n(input.shipping);
  const taxes = n(input.taxes);
  // Les remises et coupons sont des montants négatifs.
  const other = round2(Number(String(input.other ?? 0).replace(",", ".")) || 0);
  const total = input.total !== undefined && input.total !== "" ? n(input.total) : round2(product + shipping + taxes + other);
  const ref = adminDb().collection(SALES).doc(orderId);
  const sale = (await ref.get()).data();
  await ref.update({
    cost: { source: "manual", total, product, shipping, taxes, other, note: String(input.note || "").slice(0, 300), aliOrderIds: input.aliOrderIds || [] },
    // Un total saisi à la main ne dit pas quel produit coûte quoi.
    lines: (sale?.lines || []).map((l) => ({ ...l, cost: null })),
    unassigned: [],
  });
}

export async function setManualFee(orderId, fee) {
  const value = round2(Math.max(0, Number(String(fee).replace(",", ".")) || 0));
  await adminDb().collection(SALES).doc(orderId).update({ stripe: { source: "manual", fee: value, net: 0, fetchedAt: Date.now() } });
}

/** Revient au coût calculé depuis AliExpress. */
export async function resetCost(orderId) {
  await applyCost(adminDb().collection(SALES).doc(orderId));
}

async function applyCost(ref) {
  const sale = (await ref.get()).data();
  if (!sale) return;
  await ref.update(await withCost(sale.lines || [], ref.id));
}

export async function removeSale(orderId) {
  await adminDb().collection(SALES).doc(orderId).delete();
}

/* --------------------------- commandes AliExpress --------------------------- */

/** Recalcule le coût des ventes du tableau de bord dont un lien AliExpress a changé. */
async function syncCost(orderId) {
  const ref = adminDb().collection(SALES).doc(orderId);
  const sale = (await ref.get()).data();
  if (!sale || sale.cost?.source === "manual") return;
  await applyCost(ref);
}

/** Montant réellement débité en euros pour une commande AliExpress payée dans une autre devise (0 pour l'effacer). */
export async function setAliEuroTotal(aliOrderId, value) {
  const eur = round2(Math.max(0, Number(String(value ?? "").replace(",", ".")) || 0));
  const ref = adminDb().collection(ALI).doc(aliOrderId);
  const order = (await ref.get()).data();
  if (!order) throw new Error("Commande AliExpress introuvable.");
  await ref.update({ eurTotal: eur });
  if (order.matchedOrderId) await syncCost(order.matchedOrderId);
}

/** Choix manuel : cet article AliExpress correspond à cette ligne de la vente (retenu pour les prochaines ventes). */
export async function assignItem(orderId, key, lineIndex) {
  const db = adminDb();
  const sale = (await db.collection(SALES).doc(orderId).get()).data();
  const line = sale?.lines?.[Number(lineIndex)];
  if (!line?.productId) throw new Error("Ligne de vente introuvable.");
  if (!key) throw new Error("Article AliExpress inconnu.");
  await db.collection("profitConfig").doc("itemMap").set({ map: { [key]: line.productId } }, { merge: true });
  // Le choix vaut pour toutes les ventes : on recalcule celles qui ont un coût AliExpress.
  const all = await db.collection(SALES).get();
  for (const d of all.docs) if (d.data().cost?.source === "aliexpress") await syncCost(d.id);
}

export async function linkAliExpress(aliOrderId, orderId) {
  const ref = adminDb().collection(ALI).doc(aliOrderId);
  const before = (await ref.get()).data();
  if (!before) throw new Error("Commande AliExpress introuvable.");
  await ref.update({ matchedOrderId: orderId || null, matchSource: orderId ? "manual" : "none" });
  for (const id of new Set([before.matchedOrderId, orderId].filter(Boolean))) await syncCost(id);
}

async function recentOrders() {
  const snap = await adminDb().collection("orders").orderBy("createdAt", "desc").limit(250).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), orderedAt: millis(d.data().createdAt) })).filter((o) => o.status !== "annulee");
}

/** Rapproche les commandes AliExpress encore libres des commandes WildTrail (même adresse). */
export async function relinkAliExpress() {
  const free = (await adminDb().collection(ALI).where("matchedOrderId", "==", null).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  if (!free.length) return 0;
  const orders = await recentOrders();
  let linked = 0;
  for (const ali of free) {
    if (/cancel|closed|refund|annul/i.test(ali.status || "")) continue;
    const { auto } = bestMatch(ali, orders);
    if (!auto) continue;
    await adminDb().collection(ALI).doc(ali.id).update({ matchedOrderId: auto.order.id, matchSource: "auto", matchScore: auto.score });
    await syncCost(auto.order.id);
    linked++;
  }
  return linked;
}

// Statuts après lesquels une commande AliExpress ne change plus (montants et statut définitifs).
const FINAL_STATUS = /complet|finish|closed|cancel|refund|delivered|termin|annul|ferm|clotur|clôtur/i;

/**
 * Parmi ces numéros, ceux que l'extension peut ne pas relire : déjà importés ET terminés.
 * Une commande « en attente de livraison » est relue à chaque fois (annulation, remboursement...).
 * C'est le serveur qui sait, donc ça marche depuis n'importe quel appareil.
 */
export async function knownFinalOrders(ids) {
  const out = [];
  for (const raw of (Array.isArray(ids) ? ids : []).slice(0, 300)) {
    const id = String(raw).replace(/\D/g, "");
    if (!id) continue;
    const data = (await adminDb().collection(ALI).doc(id).get()).data();
    if (data && FINAL_STATUS.test(data.status || "")) out.push(id);
  }
  return out;
}

const clean = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const money = (v) => round2(Number(String(v ?? "").replace(",", ".")) || 0);

/** Enregistre les commandes lues par l'extension, puis les rapproche des ventes. */
export async function importAliExpress(list) {
  const batch = adminDb().batch();
  let count = 0;
  for (const raw of (Array.isArray(list) ? list : []).slice(0, 200)) {
    const id = clean(raw?.aliOrderId, 40).replace(/\D/g, "");
    if (!id) continue;
    const ref = adminDb().collection(ALI).doc(id);
    const existing = (await ref.get()).data();
    batch.set(
      ref,
      {
        aliOrderId: id,
        date: Number(raw.date) || 0,
        status: clean(raw.status, 80),
        currency: clean(raw.currency, 5).toUpperCase() || "EUR",
        total: money(raw.total),
        itemsTotal: money(raw.itemsTotal),
        shipping: money(raw.shipping),
        tax: money(raw.tax),
        discount: money(raw.discount),
        items: (Array.isArray(raw.items) ? raw.items : []).slice(0, 30).map((i) => ({ itemId: clean(i.itemId, 20).replace(/\D/g, ""), title: clean(i.title, 160), qty: Number(i.qty) || 1, price: money(i.price) })),
        address: {
          name: clean(raw.address?.name),
          line1: clean(raw.address?.line1),
          line2: clean(raw.address?.line2),
          city: clean(raw.address?.city),
          zip: clean(raw.address?.zip, 20),
          country: clean(raw.address?.country),
        },
        importedAt: Date.now(),
        // Un lien déjà établi (même à la main) est conservé.
        matchedOrderId: existing?.matchedOrderId ?? null,
        ...(existing?.matchSource ? { matchSource: existing.matchSource } : {}),
      },
      { merge: true }
    );
    count++;
  }
  await batch.commit();
  const linked = await relinkAliExpress();
  // Une commande déjà liée peut avoir changé de montant : le coût des ventes suit.
  const matched = (await adminDb().collection(ALI).where("matchedOrderId", "!=", null).get()).docs.map((d) => d.data().matchedOrderId);
  for (const id of new Set(matched)) await syncCost(id);
  return { imported: count, linked };
}

/* ------------------------------ clé de l'extension ------------------------------ */

const hash = (key) => createHash("sha256").update(key).digest("hex");

/** Nouvelle clé (affichée une seule fois) : seule son empreinte est conservée. */
export async function createExtensionKey() {
  const key = `wt_${randomBytes(24).toString("hex")}`;
  await adminDb().collection("profitConfig").doc("extension").set({ keyHash: hash(key), createdAt: Date.now() });
  return key;
}

export async function extensionKeyConfigured() {
  return Boolean((await adminDb().collection("profitConfig").doc("extension").get()).data()?.keyHash);
}

export async function validExtensionKey(key) {
  const stored = (await adminDb().collection("profitConfig").doc("extension").get()).data()?.keyHash;
  if (!stored || !key) return false;
  const a = Buffer.from(hash(String(key)));
  const b = Buffer.from(stored);
  return a.length === b.length && timingSafeEqual(a, b);
}

/* --------------------------------- tableau de bord --------------------------------- */

export async function overview() {
  const db = adminDb();
  const [salesSnap, aliSnap, orders, keyOk] = await Promise.all([
    db.collection(SALES).get(),
    db.collection(ALI).orderBy("date", "desc").limit(300).get(),
    recentOrders(),
    extensionKeyConfigured(),
  ]);

  const sales = salesSnap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.orderedAt - a.orderedAt);
  const inDashboard = new Set(sales.map((s) => s.id));
  const aliOrders = aliSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    sales,
    pending: orders
      .filter((o) => !inDashboard.has(o.id))
      .slice(0, 100)
      .map((o) => ({
        id: o.id,
        orderedAt: o.orderedAt,
        name: o.customer?.name || "",
        countryLabel: normalizeCountry(o.customer?.country).label,
        total: round2(o.total),
        itemCount: (o.items || []).reduce((n, i) => n + (Number(i.qty) || 0), 0),
        stripe: Boolean(o.payment?.paymentIntentId),
      })),
    aliOrders: aliOrders.map((o) => ({
      id: o.id,
      date: o.date,
      status: o.status,
      total: o.total,
      currency: o.currency,
      eurTotal: o.eurTotal || 0,
      name: o.address?.name || "",
      zip: o.address?.zip || "",
      items: (o.items || []).map((i) => i.title).slice(0, 3),
      matchedOrderId: o.matchedOrderId || null,
      matchSource: o.matchSource || "",
    })),
    extensionKeyConfigured: keyOk,
  };
}

