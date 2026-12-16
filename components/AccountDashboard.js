"use client";

import { useEffect, useState } from "react";
import Link from "@/components/LocaleLink";
import { logout } from "@/lib/auth";
import { getOrdersByUser, ORDER_STATUSES } from "@/lib/orders";
import { useT, useLang, usePrice } from "@/lib/i18n/client";
import { LANG_INFO } from "@/lib/i18n/config";

// Libellés des statuts (copie de ORDER_STATUSES de lib/orders.js, pour la traduction à l'affichage).
// i18n-keys
const STATUS_LABELS = {
  nouvelle: "Nouvelle",
  en_preparation: "En préparation",
  expediee: "Expédiée",
  livree: "Livrée",
  annulee: "Annulée",
};

function statusLabel(value, t) {
  if (STATUS_LABELS[value]) return t(STATUS_LABELS[value]);
  return ORDER_STATUSES.find((s) => s.value === value)?.label || value;
}

export default function AccountDashboard({ user }) {
  const t = useT();
  const lang = useLang();
  const price = usePrice();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getOrdersByUser(user.uid).then((o) => {
      setOrders(o);
      setLoading(false);
    });
  }, [user.uid]);

  return (
    <div>
      <div className="account-summary">
        <p>
          {t("Connecté en tant que")} <strong>{user.displayName || user.email}</strong>
        </p>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => logout()}>
          {t("Se déconnecter")}
        </button>
      </div>

      <h2 className="reco-title" style={{ marginTop: 32 }}>
        {t("Mes commandes")}
      </h2>

      {loading ? (
        <p style={{ color: "var(--ink-soft)" }}>{t("Chargement…")}</p>
      ) : orders.length ? (
        <div style={{ overflowX: "auto" }}>
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("N° commande")}</th>
                <th>{t("Date")}</th>
                <th>{t("Total")}</th>
                <th>{t("Statut")}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>{o.id.slice(0, 8)}</td>
                  <td>{o.createdAt?.seconds ? new Date(o.createdAt.seconds * 1000).toLocaleDateString(LANG_INFO[lang]?.intl || "fr-FR") : "—"}</td>
                  <td>{price(o.total)}</td>
                  <td>
                    <span className={`status-pill ${o.status === "annulee" ? "annulee" : ""}`}>
                      {statusLabel(o.status, t)}
                    </span>
                  </td>
                  <td className="row-actions">
                    <Link href={`/commande/confirmation/${o.id}`}>{t("Voir")}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p style={{ color: "var(--ink-soft)" }}>
          {t("Aucune commande pour le moment. Les commandes payées en ligne par carte bancaire n'apparaissent pas ici — leur suivi se fait par l'e-mail de confirmation envoyé après l'achat.")}
        </p>
      )}
    </div>
  );
}
