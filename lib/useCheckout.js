"use client";

import { useRouter } from "next/navigation";
import { useCart } from "./cart-context";
import { useLocalePath } from "./i18n/client";
import { trackBeginCheckout } from "./gtag";
import { trackClarityEvent } from "./clarity";
import { getVisitorId, logCheckoutStart } from "./cartActivity";

/** « Finaliser ma commande » : mène à la page de paiement du site. */
export function useCheckout() {
  const router = useRouter();
  const lp = useLocalePath();
  const { items, total, user, closeDrawer } = useCart();

  function goToCheckout() {
    trackBeginCheckout({ items, value: total });
    trackClarityEvent("finaliser_ma_commande");
    logCheckoutStart({ visitorId: getVisitorId(), user, items, value: total });
    closeDrawer();
    router.push(lp("/commande"));
  }

  return { goToCheckout };
}
