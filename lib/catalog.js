// Catalogue du site (nom, description, prix, variantes), stocké dans Firestore : champ "shop" de
// shopifyProductContent/{id}. Remplace la Storefront API de Shopify.
//
// Les noms "shopify" (collection, source, shopifyVariantId, identifiants gid://shopify/...) sont
// conservés volontairement : ce sont des identifiants déjà enregistrés dans les paniers des
// visiteurs, les packs, les avis et le flux Google Merchant. Les changer casserait ces liens.
import { getShopifyProductContent, getSharedShopifyProductContent } from "./shopifyContent";

const PRODUCT_GID = "gid://shopify/Product/";

/** Fiche Firestore → même forme de "produit" que celle attendue par mergeShopifyProduct. */
function toProductNode(docId, content) {
  const shop = content?.shop;
  if (!shop?.title || !shop.variants?.length) return null;
  const variants = shop.variants.map((v) => ({
    id: v.id,
    title: v.title,
    availableForSale: v.availableForSale !== false,
    price: { amount: String(v.price) },
    compareAtPrice: v.compareAtPrice ? { amount: String(v.compareAtPrice) } : null,
  }));
  const photo = content.images?.find((img) => img.url && img.type !== "video");
  return {
    id: PRODUCT_GID + docId,
    title: shop.title,
    handle: shop.handle || docId,
    description: shop.description || "",
    availableForSale: variants.some((v) => v.availableForSale),
    featuredImage: photo ? { url: photo.url, altText: photo.alt || "" } : null,
    images: { nodes: [] },
    priceRange: { minVariantPrice: { amount: String(Math.min(...shop.variants.map((v) => v.price))) } },
    variants: { nodes: variants },
  };
}

/** Tous les produits du catalogue, dans leur ordre d'affichage, avec le contenu de leur fiche. */
export async function getCatalogEntries() {
  return catalogEntriesFrom(await getSharedShopifyProductContent());
}

/** Fiches { id: contenu } → produits du catalogue triés (utilisé aussi par la copie de secours du paiement). */
export function catalogEntriesFrom(contentMap) {
  return Object.entries(contentMap)
    .map(([docId, content]) => ({ docId, content, node: toProductNode(docId, content) }))
    .filter((entry) => entry.node)
    .sort((a, b) => (a.content.shop.position ?? 999) - (b.content.shop.position ?? 999));
}

export async function getCatalogProducts() {
  return (await getCatalogEntries()).map((entry) => entry.node);
}

export async function getCatalogProductById(docId) {
  return toProductNode(docId, await getShopifyProductContent(docId));
}
