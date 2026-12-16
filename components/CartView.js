"use client";

import Link from "@/components/LocaleLink";
import Image from "next/image";
import { useCart, translateVariant } from "@/lib/cart-context";
import { useT, usePrice } from "@/lib/i18n/client";
import { useCheckout } from "@/lib/useCheckout";
import QtyStepper from "./QtyStepper";
import { CartIcon } from "./Icons";

export default function CartView() {
  const { items, total, updateQty, removeItem } = useCart();
  const { goToCheckout } = useCheckout();
  const t = useT();
  const price = usePrice();

  if (!items.length) {
    return (
      <main className="container">
        <div className="empty-state">
          <CartIcon style={{ width: 48, height: 48, color: "var(--ink-faint)", marginBottom: 16 }} />
          <h2>{t("Votre panier est vide")}</h2>
          <p style={{ marginBottom: 24 }}>{t("Parcourez notre catalogue pour trouver votre prochaine caméra.")}</p>
          <Link href="/produits" className="btn btn-primary">
            {t("Découvrir nos Produits")}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="container">
      <h1 className="page-title">{t("Votre Panier")}</h1>
      <div className="cart-layout">
        <div>
          {items.map((item) => (
            <div className="cart-line" key={item.key}>
              <div className="cart-line-thumb">
                {item.image ? (
                  <Image src={item.image} alt={item.name} fill sizes="80px" style={{ objectFit: "contain" }} />
                ) : null}
              </div>
              <div>
                <h3>{item.name}</h3>
                {item.variant ? <div className="variant">{t("Variante : {variant}", { variant: translateVariant(item.variant, t) })}</div> : null}
                <button className="remove-btn" onClick={() => removeItem(item.key)}>
                  {t("Retirer")}
                </button>
              </div>
              <QtyStepper value={item.qty} onChange={(v) => updateQty(item.key, v)} />
              <div className="price">{price(item.qty * item.price)}</div>
            </div>
          ))}
        </div>

        <div className="summary-card">
          <h2>{t("Résumé")}</h2>
          <div className="summary-row">
            <span>{t("Sous-total")}</span>
            <span>{price(total)}</span>
          </div>
          <div className="summary-row">
            <span>{t("Livraison")}</span>
            <span>{t("Gratuite")}</span>
          </div>
          <div className="summary-row total">
            <span>{t("Total")}</span>
            <span>{price(total)}</span>
          </div>

          <button type="button" className="btn btn-accent btn-lg btn-block" style={{ marginTop: 18 }} onClick={goToCheckout}>
            {t("Payer en ligne")}
          </button>
        </div>
      </div>
    </main>
  );
}
