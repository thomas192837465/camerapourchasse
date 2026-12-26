import { notFound, permanentRedirect } from "next/navigation";
import { getCategories, isVisible, categoryAncestors, descendantSlugs, buildCategoryTree } from "@/lib/i18n/data";
import { getProductBySlug, getPublishedProducts } from "@/lib/i18n/data";
import { getSettings } from "@/lib/i18n/data";
import { getPostBySlug } from "@/lib/posts";
import { pageMetadata } from "@/lib/metadata";
import { productPath } from "@/lib/productUrl";
import ProductListing from "@/components/ProductListing";
import ProductPage, { productMetadata } from "@/components/ProductPage";
import { setLang, t, lp } from "@/lib/i18n/server";
import { assertDataLoaded } from "@/lib/dataHealth";

export const revalidate = 60;

// Page générée à la première visite puis gardée en cache (revalidate). Sans cette fonction, même
// vide, Next.js recalcule la page à chaque visite.
export function generateStaticParams() {
  return [];
}

// Anciennes pages supprimées : tant qu'aucune catégorie ne reprend ces adresses (ou ne les liste
// dans ses "Anciennes adresses"), elles redirigent vers la page Nos caméras plutôt qu'une erreur 404.
// piege-photo → l'article /blog/piege-photo dès qu'il est publié.
const RETIRED = {
  "piege-photo": { post: "piege-photo" },
  "camera-de-chasse-sans-abonnement": {},
  "cameras-de-chasse-connectees": {},
  "camera-de-chasse-4g": {},
  "camera-de-chasse-wifi": {},
};

// /produits/{segment} sert, dans cet ordre :
//  1. une catégorie (son slug),
//  2. une ancienne adresse de catégorie (champ "Anciennes adresses" de la catégorie) → redirection,
//  3. une fiche produit (son slug ; un ancien slug ou le handle Shopify redirige vers le bon),
//  4. une ancienne page supprimée (RETIRED) → redirection vers /produits.
// Une catégorie masquée dans l'admin n'a plus de page : son adresse suit les règles 2 et 4
// (catégorie qui la liste dans ses anciennes adresses, sinon RETIRED, sinon /produits).
async function resolve(segment) {
  const all = await getCategories();
  const categories = all.filter(isVisible);
  const category = categories.find((c) => c.slug === segment);
  if (category) return { category, categories };
  const renamed = categories.find((c) => (c.formerSlugs || []).includes(segment));
  if (renamed) return { redirectTo: `/produits/${renamed.slug}` };
  const hidden = all.some((c) => c.slug === segment);
  if (!hidden) {
    const product = await getProductBySlug(segment);
    if (product) return { product };
  }
  const retired = RETIRED[segment] || (hidden ? {} : null);
  if (retired) {
    const post = retired.post ? await getPostBySlug(retired.post).catch(() => null) : null;
    return { redirectTo: post ? `/blog/${retired.post}` : "/produits" };
  }
  return {};
}

export async function generateMetadata({ params }) {
  setLang((await params).lang);
  const { categorie } = await params;
  const { category, product } = await resolve(categorie);
  if (product) return productMetadata(product);
  if (!category) return {};
  return pageMetadata(`/produits/${category.slug}`, {
    title: category.seo?.metaTitle || category.name,
    description:
      category.seo?.metaDescription ||
      t("Découvrez notre sélection {name} chez WildTrail.", { name: category.name }),
    images: category.image?.url ? [category.image.url] : undefined,
  });
}

export default async function CategoryOrProductPage({ params }) {
  setLang((await params).lang);
  const { categorie } = await params;
  const { category, categories, product, redirectTo } = await resolve(categorie);
  assertDataLoaded();

  if (redirectTo) permanentRedirect(lp(redirectTo));

  if (category) {
    // Page d'un rayon : ses produits + ceux de toutes ses sous-catégories.
    const scope = [category.slug, ...descendantSlugs(category, categories)];
    const ancestors = categoryAncestors(category, categories);
    const subcategories = buildCategoryTree(categories).find((r) => r.slug === category.slug)?.children
      || categories.filter((c) => c.parentId === category.slug);
    const [products, navigation, content] = await Promise.all([
      getPublishedProducts({ categoryIds: scope, excludePromo: true }),
      getSettings("navigation"),
      getSettings("content"),
    ]);
    assertDataLoaded();

    return (
      <ProductListing
        categories={categories}
        products={products}
        selectedCategorySlugs={[category.slug]}
        title={category.h1 || category.name}
        intro={category.intro}
        category={category}
        ancestors={ancestors}
        subcategories={subcategories}
        listingLabel={navigation.productsLabel || t("Nos caméras")}
        allLabel={content.produitsFiltersAllLabel || t("Toutes nos caméras")}
        siteUrl={process.env.NEXT_PUBLIC_SITE_URL || ""}
      />
    );
  }

  if (!product) notFound();
  if (productPath(product) !== `/produits/${categorie}`) permanentRedirect(lp(productPath(product)));
  return <ProductPage product={product} />;
}
