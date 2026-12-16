import CartView from "@/components/CartView";
import { setLang, t, lp } from "@/lib/i18n/server";

export async function generateMetadata({ params }) {
  setLang((await params).lang);
  return {
    title: t("Votre panier"),
    robots: { index: false, follow: true },
  };
}

export default async function CartPage({ params }) {
  setLang((await params).lang);
  return <CartView />;
}
