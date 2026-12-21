"use client";

import { useMemo, useState } from "react";
import { byCategory, byCountry, filterSales, hasCost, lineBreakdown, lossLines, saleProfit, summarize } from "@/lib/profitStats";
import { csvToOrders } from "@/lib/aliexpressCsv";

const eur = (n) => `${(Number(n) || 0).toFixed(2).replace(".", ",")} €`;
const day = (ms) => (ms ? new Date(ms).toLocaleDateString("fr-FR") : "—");
const DAY = 86400000;

const PERIODS = [
  { value: "30", label: "30 derniers jours" },
  { value: "90", label: "90 derniers jours" },
  { value: "year", label: "Cette année" },
  { value: "all", label: "Tout" },
];

function periodRange(value) {
  const now = Date.now();
  if (value === "all") return { from: 0, to: Infinity };
  if (value === "year") return { from: new Date(new Date().getFullYear(), 0, 1).getTime(), to: Infinity };
  return { from: now - Number(value) * DAY, to: Infinity };
}

const tone = (n) => (n < 0 ? "#b3261e" : "inherit");

function Bar({ value, max }) {
  const width = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div style={{ background: "var(--border)", borderRadius: 4, height: 6, minWidth: 60 }}>
      <div style={{ width: `${width}%`, height: 6, borderRadius: 4, background: "var(--green-500, #7fae22)" }} />
    </div>
  );
}

function Breakdown({ title, rows }) {
  const max = Math.max(0, ...rows.map((r) => r.revenue));
  return (
    <div className="admin-card">
      <h2>{title}</h2>
      {rows.length ? (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{title.replace("Par ", "").replace(/^./, (c) => c.toUpperCase())}</th>
              <th>Ventes</th>
              <th>Chiffre d&apos;affaires</th>
              <th>Frais Stripe</th>
              <th>Coût d&apos;achat</th>
              <th>Marge</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key || "x"}>
                <td>{r.label}</td>
                <td>{r.count}</td>
                <td>{eur(r.revenue - r.refunded)}</td>
                <td>{eur(r.fees)}</td>
                <td>{eur(r.cost)}</td>
                <td style={{ color: tone(r.profit) }}>
                  <strong>{eur(r.profit)}</strong> <span className="form-hint">({r.margin} %)</span>
                  {r.incomplete ? <div className="form-hint">{r.incomplete} sans coût</div> : null}
                </td>
                <td style={{ width: 90 }}>
                  <Bar value={r.revenue} max={max} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="form-hint">Aucune vente sur cette période.</p>
      )}
    </div>
  );
}

function NumberField({ label, value, onChange, allowNegative = false }) {
  return (
    <div className="form-field">
      <label>{label}</label>
      <input type="number" min={allowNegative ? undefined : "0"} step="0.01" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** Marge produit par produit : repère un article vendu moins cher qu'il ne coûte, même si la commande est bénéficiaire. */
function ProductDetail({ sale, run, busy }) {
  const rows = lineBreakdown(sale);
  const unassigned = sale.unassigned || [];
  if (rows.length < 2 && !unassigned.length) return null;
  const manual = sale.cost?.source === "manual";
  return (
    <>
      <h3 style={{ fontSize: "0.95rem", margin: "12px 0 6px" }}>Détail par produit</h3>
      {manual ? (
        <p className="form-hint">Le coût est saisi à la main pour la commande entière : le détail par produit n&apos;est pas disponible.</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>Produit</th>
              <th>Encaissé</th>
              <th>Frais Stripe</th>
              <th>Coût d&apos;achat</th>
              <th>Marge</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>
                  {r.qty} × {r.name}
                </td>
                <td>{eur(r.revenue)}</td>
                <td>{eur(r.fee)}</td>
                <td>{r.cost === null ? <span className="form-hint">inconnu</span> : eur(r.cost)}</td>
                <td style={{ color: r.profit !== null && r.profit < 0 ? "#b3261e" : "inherit" }}>
                  {r.profit === null ? "—" : <strong>{eur(r.profit)}</strong>}
                  {r.profit !== null && r.profit < 0 ? <div className="status-pill draft">vendu à perte</div> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!manual && unassigned.length ? (
        <div className="banner warning" style={{ marginTop: 10 }}>
          <strong>Articles AliExpress à rattacher à un produit de la vente :</strong>
          {unassigned.map((u) => (
            <div key={u.aliOrderId + u.key} style={{ marginTop: 8 }}>
              {u.qty} × {u.title.slice(0, 70)} — {eur(u.cost)}
              <select
                style={{ marginLeft: 8 }}
                value=""
                disabled={busy}
                onChange={(e) => e.target.value !== "" && run("assignItem", { orderId: sale.id, itemKey: u.key, lineIndex: Number(e.target.value) })}
              >
                <option value="">— C&apos;est quel produit ? —</option>
                {sale.lines.map((l, i) => (
                  <option key={i} value={i}>
                    {l.name.slice(0, 60)}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <div className="form-hint">Ton choix est retenu : la prochaine fois, cet article sera reconnu tout seul.</div>
        </div>
      ) : null}
    </>
  );
}

/** Commande AliExpress payée dans une autre devise : on saisit ce qui a réellement été débité en euros. */
function EuroAmount({ order, run, busy }) {
  const [value, setValue] = useState(order.eurTotal ? String(order.eurTotal) : "");
  if (order.currency === "EUR" && !order.eurTotal) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "end", gap: 8, margin: "4px 0 10px 18px" }}>
      <div className="form-field">
        <label>Montant débité en euros ({order.total} {order.currency === "EUR" ? "€ affichés" : order.currency} sur AliExpress)</label>
        <input type="number" min="0" step="0.01" value={value} onChange={(e) => setValue(e.target.value)} placeholder="ex : 44,20" />
      </div>
      <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => run("euroTotal", { aliOrderId: order.id, eurTotal: value })}>
        Enregistrer
      </button>
      <span className="form-hint">Les articles, la livraison et les taxes sont convertis dans les mêmes proportions.</span>
    </div>
  );
}

/** Édition du coût d'achat et des frais d'une vente. */
function SaleEditor({ sale, aliOrders, run, busy, close }) {
  const [cost, setCost] = useState({
    product: sale.cost?.product ?? 0,
    shipping: sale.cost?.shipping ?? 0,
    taxes: sale.cost?.taxes ?? 0,
    other: sale.cost?.other ?? 0,
    note: sale.cost?.note || "",
  });
  const [fee, setFee] = useState(sale.stripe?.fee ?? 0);
  const linked = aliOrders.filter((o) => o.matchedOrderId === sale.id);
  const free = aliOrders.filter((o) => !o.matchedOrderId && !/cancel|closed|refund|annul/i.test(o.status || "")).slice(0, 30);
  const total = ["product", "shipping", "taxes", "other"].reduce((n, k) => n + (Number(cost[k]) || 0), 0);

  return (
    <div className="admin-card" style={{ borderColor: "var(--green-500, #7fae22)" }}>
      <h2>Coût de la vente de {sale.customerName}</h2>

      <ProductDetail sale={sale} run={run} busy={busy} />

      <h3 style={{ fontSize: "0.95rem", margin: "12px 0 6px" }}>Commandes AliExpress liées</h3>
      {linked.length ? (
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {linked.map((o) => (
            <li key={o.id}>
              n° {o.id} — {day(o.date)} — {o.eurTotal ? `${eur(o.eurTotal)} débités (${o.total} ${o.currency} sur AliExpress)` : o.currency !== "EUR" ? `${o.total} ${o.currency}` : eur(o.total)}{" "}
              <span className="form-hint">{o.matchSource === "auto" ? "(trouvée par l'adresse)" : "(liée à la main)"}</span>{" "}
              <button type="button" className="icon-btn" disabled={busy} onClick={() => run("link", { aliOrderId: o.id, orderId: null })}>
                Délier
              </button>
              <EuroAmount order={o} run={run} busy={busy} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="form-hint">Aucune commande AliExpress liée à cette vente.</p>
      )}
      {free.length ? (
        <div className="form-field" style={{ marginTop: 10 }}>
          <label>Lier une commande AliExpress non rapprochée</label>
          <select
            value=""
            disabled={busy}
            onChange={(e) => e.target.value && run("link", { aliOrderId: e.target.value, orderId: sale.id })}
          >
            <option value="">— Choisir —</option>
            {free.map((o) => (
              <option key={o.id} value={o.id}>
                {day(o.date)} · {o.name || "?"} · {o.zip} · {eur(o.total)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <h3 style={{ fontSize: "0.95rem", margin: "16px 0 6px" }}>Détail du coût d&apos;achat</h3>
      {sale.cost?.currencyWarning ? <div className="banner warning">{sale.cost.currencyWarning}</div> : null}
      <div className="form-grid">
        <NumberField label="Produits (€)" value={cost.product} onChange={(v) => setCost({ ...cost, product: v })} />
        <NumberField label="Livraison (€)" value={cost.shipping} onChange={(v) => setCost({ ...cost, shipping: v })} />
        <NumberField label="Taxes et douane (€)" value={cost.taxes} onChange={(v) => setCost({ ...cost, taxes: v })} />
        <NumberField allowNegative label="Autres frais ou remises (€, négatif pour une remise)" value={cost.other} onChange={(v) => setCost({ ...cost, other: v })} />
        <div className="form-field full">
          <label>Note</label>
          <input value={cost.note} onChange={(e) => setCost({ ...cost, note: e.target.value })} />
        </div>
      </div>
      <p>
        Total du coût d&apos;achat : <strong>{eur(total)}</strong>
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run("cost", { orderId: sale.id, cost: { ...cost, total: "" } }).then(close)}>
          Enregistrer le coût
        </button>
        {sale.cost?.source === "manual" ? (
          <button type="button" className="btn btn-outline" disabled={busy} onClick={() => run("resetCost", { orderId: sale.id }).then(close)}>
            Revenir au coût AliExpress
          </button>
        ) : null}
        <button type="button" className="btn btn-outline" onClick={close}>
          Fermer
        </button>
      </div>

      <h3 style={{ fontSize: "0.95rem", margin: "20px 0 6px" }}>Frais Stripe</h3>
      <p className="form-hint">
        {sale.stripe?.source === "stripe" && !sale.stripe.error && !sale.stripe.pending
          ? `Lus chez Stripe : ${eur(sale.stripe.fee)}${sale.stripe.method ? ` (${sale.stripe.method})` : ""}.`
          : sale.stripe?.source === "manual"
            ? "Saisis à la main."
            : sale.stripe?.error || (sale.stripe?.pending ? "Pas encore disponibles chez Stripe." : "Commande sans paiement Stripe (ex : ancienne commande Shopify) : à saisir à la main.")}
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "end" }}>
        <NumberField label="Frais (€)" value={fee} onChange={setFee} />
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => run("fee", { orderId: sale.id, fee })}>
          Enregistrer les frais
        </button>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => run("refresh", { orderId: sale.id })}>
          Relire chez Stripe
        </button>
        <button
          type="button"
          className="btn btn-outline"
          disabled={busy}
          style={{ color: "var(--gold)" }}
          onClick={() => window.confirm("Retirer cette vente du tableau de bord ? La commande n'est pas supprimée.") && run("remove", { orderId: sale.id }).then(close)}
        >
          Retirer du tableau de bord
        </button>
      </div>
    </div>
  );
}

function ExtensionCard({ data, run, busy }) {
  const [key, setKey] = useState("");
  const [csvMessage, setCsvMessage] = useState("");
  const unmatched = data.aliOrders.filter((o) => !o.matchedOrderId && !/cancel|closed|refund|annul/i.test(o.status || ""));
  return (
    <div className="admin-card">
      <h2>Commandes AliExpress</h2>
      <p className="form-hint" style={{ marginBottom: 10 }}>
        Chaque commande AliExpress importée est rapprochée d&apos;une vente par l&apos;adresse de livraison. {data.aliOrders.length} commande(s)
        importée(s), dont {unmatched.length} sans vente correspondante. Importe un fichier CSV, ou utilise l&apos;extension de navigateur.
      </p>
      <div className="form-field" style={{ marginBottom: 12 }}>
        <label>Importer un fichier CSV de commandes AliExpress</label>
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              const { orders, skipped } = csvToOrders(await file.text());
              const res = await run("importCsv", { orders });
              setCsvMessage(res ? `${res.imported} commande(s) importée(s), ${res.linked} rapprochée(s) d'une vente${skipped ? `, ${skipped} ligne(s) ignorée(s)` : ""}.` : "L'import a échoué.");
            } catch (err) {
              setCsvMessage(err.message);
            }
          }}
        />
        {csvMessage ? <span className="form-hint">{csvMessage}</span> : null}
      </div>
      {key ? (
        <div className="banner warning">
          Clé de l&apos;extension (affichée une seule fois, à coller dans l&apos;extension) :
          <br />
          <code style={{ userSelect: "all", wordBreak: "break-all" }}>{key}</code>
        </div>
      ) : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button
          type="button"
          className="btn btn-outline"
          disabled={busy}
          onClick={async () => {
            if (data.extensionKeyConfigured && !window.confirm("Une clé existe déjà. En créer une nouvelle désactive l'ancienne. Continuer ?")) return;
            const res = await run("extensionKey");
            if (res?.key) setKey(res.key);
          }}
        >
          {data.extensionKeyConfigured ? "Remplacer la clé de l'extension" : "Créer la clé de l'extension (pour l'extension de navigateur)"}
        </button>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => run("relink")}>
          Relancer le rapprochement
        </button>
      </div>
    </div>
  );
}

/**
 * @param data    résultat de l'action « overview » de /api/admin/profit
 * @param run     (action, payload) => Promise — envoie l'action au serveur puis recharge les données
 */
export default function ProfitDashboard({ data, run, busy, error }) {
  const [period, setPeriod] = useState("90");
  const [category, setCategory] = useState("");
  const [country, setCountry] = useState("");
  const [editing, setEditing] = useState("");

  const categories = useMemo(() => {
    const m = new Map();
    for (const s of data.sales) for (const l of s.lines || []) m.set(l.categoryId || "", l.categoryName || "Sans catégorie");
    return [...m.entries()];
  }, [data.sales]);
  const countries = useMemo(() => [...new Map(data.sales.map((s) => [s.country || "", s.countryLabel || "Pays inconnu"])).entries()], [data.sales]);

  const shown = useMemo(() => filterSales(data.sales, { ...periodRange(period), category, country }), [data.sales, period, category, country]);
  const total = useMemo(() => summarize(shown), [shown]);
  const editingSale = data.sales.find((s) => s.id === editing);
  const losses = useMemo(() => lossLines(shown), [shown]);

  return (
    <>
      <div className="admin-header">
        <div>
          <h1>Rentabilité</h1>
          <p>Ce que chaque vente rapporte, une fois déduits les frais Stripe et le coût d&apos;achat AliExpress.</p>
        </div>
      </div>

      {error ? <div className="banner error">{error}</div> : null}

      <div className="admin-card" style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
        <div className="form-field">
          <label>Période</label>
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label>Catégorie</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Toutes</option>
            {categories.map(([key, label]) => (
              <option key={key || "x"} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label>Pays</label>
          <select value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="">Tous</option>
            {countries.map(([key, label]) => (
              <option key={key || "x"} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="value">{total.count}</div>
          <div className="label">Ventes</div>
        </div>
        <div className="stat-card">
          <div className="value">{eur(total.revenue - total.refunded)}</div>
          <div className="label">Chiffre d&apos;affaires{total.refunded ? ` (après ${eur(total.refunded)} remboursés)` : ""}</div>
        </div>
        <div className="stat-card">
          <div className="value">{eur(total.fees)}</div>
          <div className="label">Frais Stripe</div>
        </div>
        <div className="stat-card">
          <div className="value">{eur(total.cost)}</div>
          <div className="label">Coût d&apos;achat</div>
        </div>
        <div className="stat-card">
          <div className="value" style={{ color: tone(total.profit) }}>
            {eur(total.profit)}
          </div>
          <div className="label">Marge ({total.margin} %)</div>
        </div>
      </div>
      {total.incomplete ? (
        <div className="banner warning">
          {total.incomplete} vente(s) n&apos;ont pas encore de coût d&apos;achat : leur marge est surestimée. Clique sur « Coût » pour le renseigner.
        </div>
      ) : null}

      {losses.length ? (
        <div className="admin-card" style={{ borderColor: "#b3261e" }}>
          <h2 style={{ color: "#b3261e" }}>Produits vendus à perte ({losses.length})</h2>
          <p className="form-hint" style={{ marginBottom: 8 }}>
            Ces produits te coûtent plus cher que ce qu&apos;ils t&apos;ont rapporté, frais d&apos;importation et frais Stripe compris, même si la commande entière est bénéficiaire.
          </p>
          <table className="admin-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Client</th>
                <th>Produit</th>
                <th>Encaissé</th>
                <th>Coût d&apos;achat</th>
                <th>Perte</th>
              </tr>
            </thead>
            <tbody>
              {losses.map((l, i) => (
                <tr key={i}>
                  <td>{day(l.orderedAt)}</td>
                  <td>{l.customerName}</td>
                  <td>
                    {l.qty} × {l.name}
                  </td>
                  <td>{eur(l.revenue)}</td>
                  <td>{eur(l.cost)}</td>
                  <td style={{ color: "#b3261e" }}>
                    <strong>{eur(l.profit)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <Breakdown title="Par catégorie" rows={byCategory(shown)} />
      <Breakdown title="Par pays" rows={byCountry(shown)} />

      {editingSale ? (
        <SaleEditor key={editingSale.id + (editingSale.cost?.total ?? 0)} sale={editingSale} aliOrders={data.aliOrders} run={run} busy={busy} close={() => setEditing("")} />
      ) : null}

      <div className="admin-card">
        <h2>Ventes du tableau de bord</h2>
        {shown.length ? (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Client</th>
                <th>Pays</th>
                <th>Encaissé</th>
                <th>Frais Stripe</th>
                <th>Coût d&apos;achat</th>
                <th>Marge</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.id}>
                  <td>{day(s.orderedAt)}</td>
                  <td>
                    {s.customerName}
                    <div className="form-hint">{(s.lines || []).map((l) => `${l.qty}× ${l.name}`).join(", ").slice(0, 70)}</div>
                  </td>
                  <td>{s.countryLabel}</td>
                  <td>
                    {eur(s.revenue)}
                    {s.refunded ? <div className="form-hint">dont {eur(s.refunded)} remboursés</div> : null}
                  </td>
                  <td>
                    {eur(s.stripe?.fee)}
                    {s.stripe?.pending || s.stripe?.error || s.stripe?.source === "none" ? <div className="form-hint">à vérifier</div> : null}
                  </td>
                  <td>
                    {hasCost(s) ? eur(s.cost.total) : <span className="status-pill draft">manquant</span>}
                    {s.cost?.source === "aliexpress" ? <div className="form-hint">AliExpress</div> : s.cost?.source === "manual" ? <div className="form-hint">saisi</div> : null}
                  </td>
                  <td style={{ color: tone(saleProfit(s)) }}>
                    <strong>{eur(saleProfit(s))}</strong>
                    {lineBreakdown(s).some((r) => r.profit !== null && r.profit < 0) ? (
                      <div className="status-pill draft" title="Un produit de cette commande est vendu moins cher qu'il ne coûte">
                        produit à perte
                      </div>
                    ) : null}
                    {(s.unassigned || []).length ? <div className="form-hint">{s.unassigned.length} article(s) à rattacher</div> : null}
                  </td>
                  <td>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditing(s.id)}>
                      Coût
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="form-hint">Aucune vente ajoutée sur cette période. Ajoute-en depuis la liste ci-dessous.</p>
        )}
      </div>

      <div className="admin-card">
        <h2>Ventes à ajouter</h2>
        {data.pending.length ? (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Client</th>
                <th>Pays</th>
                <th>Articles</th>
                <th>Total</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.pending.map((o) => (
                <tr key={o.id}>
                  <td>{day(o.orderedAt)}</td>
                  <td>{o.name}</td>
                  <td>{o.countryLabel}</td>
                  <td>{o.itemCount}</td>
                  <td>{eur(o.total)}</td>
                  <td>
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => run("add", { orderId: o.id })}>
                      Ajouter au dashboard
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="form-hint">Toutes les commandes récentes sont déjà dans le tableau de bord.</p>
        )}
      </div>

      <ExtensionCard data={data} run={run} busy={busy} />
    </>
  );
}
