import { NextResponse } from "next/server";
import { getPublishedProducts } from "@/lib/products";

export const dynamic = "force-dynamic";

// Meilleures ventes proposées dans le panier latéral. Passe par le serveur (liste partagée) : lue
// depuis le navigateur, chaque ouverture du panier relisait tous les produits dans Firestore.
export async function GET() {
  const products = await getPublishedProducts({ isBestSeller: true, excludePromo: true });
  return NextResponse.json({
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      price: p.price,
      compareAtPrice: p.compareAtPrice,
      images: p.images,
      variants: (p.variants || []).slice(0, 1).map((v) => ({ name: v.name })),
      source: p.source,
      shopifyVariantId: p.shopifyVariantId,
      hideQtyTiers: p.hideQtyTiers,
    })),
  });
}
