// Fichier CSV des commandes AliExpress : format lu par l'import de l'admin (Rentabilité).
// Séparateur « ; », décimales avec un point, dates AAAA-MM-JJ, encodage UTF-8 : s'ouvre dans Excel.

export const CSV_COLUMNS = [
  "aliOrderId", "date", "status", "currency", "total", "itemsTotal", "shipping", "tax", "discount",
  "items", "name", "line1", "line2", "city", "zip", "country",
];

const cell = (v) => {
  const s = String(v ?? "");
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const day = (ms) => (ms ? new Date(Number(ms)).toISOString().slice(0, 10) : "");

export function ordersToCsv(orders) {
  const rows = orders.map((o) => [
    o.aliOrderId, day(o.date), o.status, o.currency, o.total, o.itemsTotal, o.shipping, o.tax, o.discount,
    (o.items || []).map((i) => `${i.qty} × ${i.itemId ? `[${i.itemId}] ` : ""}${i.title} @ ${i.price}`).join(" | "),
    o.address?.name, o.address?.line1, o.address?.line2, o.address?.city, o.address?.zip, o.address?.country,
  ]);
  return "﻿" + [CSV_COLUMNS, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

/** Lecture tolérante : séparateur « ; », « , » ou tabulation, guillemets, retours à la ligne dans les cellules. */
export function parseCsv(text) {
  const src = String(text || "").replace(/^﻿/, "");
  const first = src.split(/\r?\n/, 1)[0] || "";
  const sep = [";", "\t", ","].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cur); cur = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x !== "")) rows.push(row);
  return rows;
}

const num = (v) => {
  const n = Number(String(v ?? "").trim().replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

function parseItems(text) {
  return String(text || "")
    .split(" | ")
    .map((part) => {
      const m = part.match(/^\s*(\d+)\s*[×x]\s*(?:\[(\d+)\]\s*)?([\s\S]*?)\s*@\s*(-?[\d.,]+)\s*$/);
      return m ? { qty: Number(m[1]), itemId: m[2] || "", title: m[3], price: num(m[4]) } : part.trim() ? { qty: 1, itemId: "", title: part.trim(), price: 0 } : null;
    })
    .filter(Boolean);
}

/** @returns {{ orders: object[], skipped: number }} commandes prêtes pour l'import (date en millisecondes). */
export function csvToOrders(text) {
  const [head, ...rows] = parseCsv(text);
  if (!head) return { orders: [], skipped: 0 };
  const index = Object.fromEntries(head.map((h, i) => [h.trim(), i]));
  if (index.aliOrderId === undefined) throw new Error("Colonne « aliOrderId » introuvable : ce n'est pas un fichier d'export de commandes AliExpress.");
  const get = (r, k) => (index[k] === undefined ? "" : r[index[k]] ?? "");
  const orders = [];
  let skipped = 0;
  for (const r of rows) {
    const id = String(get(r, "aliOrderId")).replace(/\D/g, "");
    if (!id) { skipped++; continue; }
    const date = Date.parse(`${String(get(r, "date")).trim()}T12:00:00Z`);
    orders.push({
      aliOrderId: id,
      date: Number.isFinite(date) ? date : 0,
      status: get(r, "status"),
      currency: get(r, "currency"),
      total: num(get(r, "total")),
      itemsTotal: num(get(r, "itemsTotal")),
      shipping: num(get(r, "shipping")),
      tax: num(get(r, "tax")),
      discount: num(get(r, "discount")),
      items: parseItems(get(r, "items")),
      address: { name: get(r, "name"), line1: get(r, "line1"), line2: get(r, "line2"), city: get(r, "city"), zip: get(r, "zip"), country: get(r, "country") },
    });
  }
  return { orders, skipped };
}
