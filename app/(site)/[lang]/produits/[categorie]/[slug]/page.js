import { notFound, permanentRedirect } from "next/navigation";
import { getProductBySlug } from "@/lib/i18n/data";
import { productPath } from "@/lib/productUrl";
import { setLang, t, lp } from "@/lib/i18n/server";

// Ancienne adresse des fiches (/produits/{catégorie}/{produit}) : redirection permanente vers
// l'adresse actuelle /produits/{produit}, pour garder les liens et le référencement existants.
export default async function LegacyProductUrl({ params }) {
  setLang((await params).lang);
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  permanentRedirect(lp(productPath(product)));
}
