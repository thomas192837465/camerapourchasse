import CheckoutView from "@/components/CheckoutView";
import { setLang, t, lp } from "@/lib/i18n/server";

export async function generateMetadata({ params }) {
  setLang((await params).lang);
  return {
    title: t("Finaliser la commande"),
    robots: { index: false, follow: true },
  };
}

export default async function CheckoutPage({ params }) {
  setLang((await params).lang);
  return <CheckoutView />;
}
