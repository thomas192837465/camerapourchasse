import { getRelatedProducts, getBundledVariant, getPublishedProducts } from "@/lib/i18n/data";
import { getSiteCategories, categoryAncestors } from "@/lib/i18n/data";
import { getSettings } from "@/lib/i18n/data";
import { defaultContent } from "@/lib/defaults";
import { pageMetadata } from "@/lib/metadata";
import { productPath } from "@/lib/productUrl";
import ProductDetail from "@/components/ProductDetail";
import { getProductContent } from "@/lib/i18n/data";
import { t } from "@/lib/i18n/server";
import { assertDataLoaded } from "@/lib/dataHealth";

/** Métadonnées d'une fiche produit (servie sur /produits/{slug}, voir lib/productUrl.js). */
export function productMetadata(product) {
  // Image de mise en avant choisie dans l'admin (SEO) en priorité, sinon la première photo du produit.
  const featuredImage = product.seo?.featuredImage?.url;
  const galleryImages = product.images?.filter((i) => i.url && i.type !== "video").map((i) => i.url) || [];
  const ogImages = featuredImage ? [featuredImage, ...galleryImages.filter((u) => u !== featuredImage)] : galleryImages;

  return pageMetadata(productPath(product), {
    title: product.seo?.metaTitle || product.name,
    description: product.seo?.metaDescription || product.shortDescription || product.description?.slice(0, 155),
    images: ogImages,
  });
}

/** Fiche produit complète. */
export default async function ProductPage({ product }) {
  const [siteCategories, related, seo, content, bundle, legal, navigation] = await Promise.all([
    getSiteCategories(),
    // Produit sans catégorie (« aucune ») : on propose le reste de la gamme.
    product.categoryId && product.categoryId !== "aucune"
      ? getRelatedProducts(product.categoryId, product.id, 24)
      : getPublishedProducts({ excludePromo: true }).then((all) => all.filter((p) => p.id !== product.id).slice(0, 24)),
    getSettings("seo"),
    getSettings("content"),
    getBundledVariant(product.pack),
    getSettings("legal"),
    getSettings("navigation"),
  ]);
  assertDataLoaded();

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "";
  // Contenu éditorial (usages, conseils, FAQ) et compléments « souvent achetés ensemble ».
  const story = getProductContent(product);
  const bundleProducts = story?.bundleWith?.length
    ? (await getPublishedProducts({})).filter((p) => story.bundleWith.includes(p.slug)).slice(0, 3)
    : [];
  const category = siteCategories.find((c) => c.slug === product.categoryId) || null;
  // Fil d'Ariane : rayon(s) parent(s) puis la catégorie du produit.
  const categoryPath = category ? [...categoryAncestors(category, siteCategories), category] : [];

  return (
    <ProductDetail
      product={product}
      category={category}
      categoryPath={categoryPath}
      related={related}
      siteName={seo.siteTitle}
      siteUrl={siteUrl}
      bundle={bundle}
      story={story}
      bundleProducts={bundleProducts}
      trustBadges={content.trustBadges}
      brandPoints={content.homeStoryPoints}
      contactEmail={legal.email}
      listingLabel={navigation.productsLabel || t("Nos caméras")}
      texts={{ ...defaultContent.pdpTexts, ...(content.pdpTexts || {}) }}
      qtyTiers={content.qtyTiersEnabled !== false ? content.qtyTiers : []}
      promo={{
        enabled: content.promoInlineEnabled !== false,
        amountLabel: content.promoInlineAmountLabel,
        title: content.promoInlineTitle,
        text: content.promoInlineText,
      }}
      testimonials={{
        title: content.testimonialsTitle,
        rating: content.testimonialsRating,
        items: content.testimonials,
      }}
    />
  );
}
