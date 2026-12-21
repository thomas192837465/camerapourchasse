// Calculs du tableau de bord de rentabilité (fonctions pures, utilisables côté navigateur et serveur).

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Une vente est « complète » quand on connaît son coût d'achat. */
export const hasCost = (sale) => Boolean(sale.cost && sale.cost.source && sale.cost.source !== "none");

/** Marge d'une vente : encaissé − remboursé − frais Stripe − coût d'achat. */
export function saleProfit(sale) {
  const revenue = Number(sale.revenue) || 0;
  const refunded = Number(sale.refunded) || 0;
  const fee = Number(sale.stripe?.fee) || 0;
  const cost = Number(sale.cost?.total) || 0;
  return round2(revenue - refunded - fee - cost);
}

/** Part de la vente attribuable à une ligne (rayon), au prorata du prix des articles. */
function shares(sale) {
  const lines = sale.lines || [];
  const gross = lines.reduce((n, l) => n + l.price * l.qty, 0);
  return lines.map((l) => (gross > 0 ? (l.price * l.qty) / gross : 1 / lines.length));
}

const EMPTY = () => ({ count: 0, revenue: 0, refunded: 0, fees: 0, cost: 0, profit: 0, incomplete: 0 });

function add(total, sale, part) {
  total.count += part === 1 ? 1 : part; // une vente répartie sur 2 rayons compte pour 1 au total
  total.revenue += (Number(sale.revenue) || 0) * part;
  total.refunded += (Number(sale.refunded) || 0) * part;
  total.fees += (Number(sale.stripe?.fee) || 0) * part;
  total.cost += (Number(sale.cost?.total) || 0) * part;
  total.profit += saleProfit(sale) * part;
  if (!hasCost(sale)) total.incomplete += part;
}

function finish(t) {
  const out = {};
  for (const k of Object.keys(t)) out[k] = k === "count" || k === "incomplete" ? Math.round(t[k] * 100) / 100 : round2(t[k]);
  out.margin = out.revenue - out.refunded > 0 ? Math.round((out.profit / (out.revenue - out.refunded)) * 1000) / 10 : 0;
  return out;
}

export function summarize(sales) {
  const total = EMPTY();
  for (const sale of sales) add(total, sale, 1);
  return finish(total);
}

/** Totaux par rayon (une vente se répartit entre les rayons de ses articles). */
export function byCategory(sales) {
  const groups = new Map();
  for (const sale of sales) {
    const lines = sale.lines || [];
    if (!lines.length) continue;
    const parts = shares(sale);
    lines.forEach((line, i) => {
      const key = line.categoryId || "";
      const g = groups.get(key) || { key, label: line.categoryName || "Sans catégorie", total: EMPTY(), sales: new Set() };
      add(g.total, sale, parts[i]);
      g.sales.add(sale.id);
      groups.set(key, g);
    });
  }
  // « Ventes » = nombre de ventes contenant cet article ; l'argent, lui, est réparti sans doublon.
  return [...groups.values()]
    .map((g) => ({ key: g.key, label: g.label, ...finish(g.total), count: g.sales.size }))
    .sort((a, b) => b.revenue - a.revenue);
}

export function byCountry(sales) {
  const groups = new Map();
  for (const sale of sales) {
    const key = sale.country || "";
    const g = groups.get(key) || { key, label: sale.countryLabel || "Pays inconnu", total: EMPTY() };
    add(g.total, sale, 1);
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({ key: g.key, label: g.label, ...finish(g.total) })).sort((a, b) => b.revenue - a.revenue);
}

/** Filtre par période (millisecondes), rayon et pays. */
export function filterSales(sales, { from = 0, to = Infinity, category = "", country = "" } = {}) {
  return sales.filter((s) => {
    const at = Number(s.orderedAt) || 0;
    if (at < from || at > to) return false;
    if (country && s.country !== country) return false;
    if (category && !(s.lines || []).some((l) => (l.categoryId || "") === category)) return false;
    return true;
  });
}

/**
 * Marge de chaque produit d'une vente : sa part de l'encaissé (au prorata des prix), sa part des frais Stripe
 * et son coût d'achat. `profit` est null tant que le coût de ce produit n'est pas connu.
 */
export function lineBreakdown(sale) {
  const lines = sale.lines || [];
  const gross = lines.reduce((n, l) => n + l.price * l.qty, 0);
  const net = (Number(sale.revenue) || 0) - (Number(sale.refunded) || 0);
  const fee = Number(sale.stripe?.fee) || 0;
  return lines.map((l) => {
    const share = gross > 0 ? (l.price * l.qty) / gross : 1 / lines.length;
    const revenue = round2(net * share);
    const feeShare = round2(fee * share);
    const cost = l.cost === null || l.cost === undefined ? null : Number(l.cost);
    return { name: l.name, qty: l.qty, revenue, fee: feeShare, cost, profit: cost === null ? null : round2(revenue - feeShare - cost) };
  });
}

/** Produits vendus à perte, toutes ventes confondues (du plus grave au moins grave). */
export function lossLines(sales) {
  const out = [];
  for (const sale of sales) {
    for (const line of lineBreakdown(sale)) {
      if (line.profit !== null && line.profit < 0) out.push({ ...line, saleId: sale.id, customerName: sale.customerName, orderedAt: sale.orderedAt });
    }
  }
  return out.sort((a, b) => a.profit - b.profit);
}
