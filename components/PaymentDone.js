"use client";

import { useEffect } from "react";
import { useCart } from "@/lib/cart-context";
import { getVisitorId } from "@/lib/cartActivity";
import { markCartRecovered } from "@/lib/cartRecovery";
import { clearDiscountCode } from "@/lib/discountCode";
import { trackPurchase } from "@/lib/gtag";

/** Au retour d'un paiement réussi : vide le panier et compte la vente (une seule fois). */
export default function PaymentDone({ orderId, purchase }) {
  const { clear, hydrated } = useCart();

  useEffect(() => {
    // Attendre que le panier soit relu du navigateur, sinon il réapparaîtrait après avoir été vidé.
    if (!hydrated) return;
    const key = `wt_paid_${orderId}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
      sessionStorage.removeItem("wt_checkout_form");
    } catch {}
    clear();
    clearDiscountCode();
    markCartRecovered(getVisitorId());
    if (purchase) trackPurchase({ orderId, ...purchase });
  }, [hydrated, orderId, purchase, clear]);

  return null;
}
