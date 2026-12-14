import Link from "next/link";
import FilterableResults from "./FilterableResults";
import ContentBlocks from "./ContentBlocks";
import ProductComparisonTable from "./ProductComparisonTable";
import { buildFaqJsonLd } from "@/lib/schema";
import { renderRichText } from "@/lib/richText";
import { isInFilters, buildCategoryTree, categoryScopes } from "@/lib/categories";
import { cloudinaryTransform } from "@/lib/cloudinaryUrl";

export default function ProductListing({
  categories,
  products,
  selectedCategorySlugs,
  title,
  category,
  ancestors = [],
  subcategories = [],
  siteUrl = "",
  intro,
  introBlocks,
  pricingBlocks,
  comparison,
  listingLabel = "Nos caméras",
  initialMaxPrice,
  allLabel = "Toutes nos caméras",
}) {
  const breadcrumbJsonLd = category
    ? {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Accueil", item: `${siteUrl}/` },
          { "@type": "ListItem", position: 2, name: listingLabel, item: `${siteUrl}/produits` },
          ...[...ancestors, category].map((c, i) => ({
            "@type": "ListItem",
            position: 3 + i,
            name: c.name,
            item: `${siteUrl}/produits/${c.slug}`,
          })),
        ],
      }
    : null;

  // Sur la fiche catégorie, la FAQ vient des blocs de la catégorie ; sur le catalogue racine,
  // des deux blocs de contenu SEO ajoutés autour du tableau comparatif.
  const faqJsonLd = category ? buildFaqJsonLd(category.blocks) : buildFaqJsonLd([...(introBlocks || []), ...(pricingBlocks || [])]);

  // Plafond du curseur de prix : 500 € au minimum, sinon le produit le plus cher (arrondi à 50 €).
  const priceCeil = Math.max(500, Math.ceil(Math.max(0, ...products.map((p) => Number(p.price) || 0)) / 50) * 50);

  // Filtres en arbre : chaque rayon suivi de ses sous-catégories (marquées `level: 1`).
  const filterCategories = buildCategoryTree(categories.filter(isInFilters)).flatMap((root) => [
    { ...root, children: undefined, level: 0 },
    ...root.children.map((c) => ({ ...c, level: 1 })),
  ]);

  return (
    <main className="container">
      {breadcrumbJsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      ) : null}
      {faqJsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      ) : null}

      {category ? (
        <nav className="breadcrumb">
          <Link href="/">Accueil</Link>
          <span className="sep">/</span>
          <Link href="/produits">{listingLabel}</Link>
          {ancestors.map((a) => (
            <span key={a.slug} className="breadcrumb-step">
              <span className="sep">/</span>
              <Link href={`/produits/${a.slug}`}>{a.name}</Link>
            </span>
          ))}
          <span className="sep">/</span>
          <span className="current">{category.name}</span>
        </nav>
      ) : null}

      <h1 className="listing-title">{title}</h1>
      {intro ? <p className="listing-intro" dangerouslySetInnerHTML={{ __html: renderRichText(intro) }} /> : null}

      {subcategories.length ? (
        <nav className="subcategory-tiles" aria-label={`Sous-catégories de ${category?.name || title}`}>
          {subcategories.map((sub) => (
            <Link key={sub.slug} href={`/produits/${sub.slug}`} className="subcategory-tile">
              {sub.image?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cloudinaryTransform(sub.image.url, "w_240,h_160,c_fill,q_auto,f_auto")} alt="" loading="lazy" />
              ) : null}
              <span>{sub.name}</span>
            </Link>
          ))}
        </nav>
      ) : null}

      <FilterableResults
        categories={filterCategories}
        scopes={categoryScopes(categories)}
        allLabel={allLabel}
        products={products}
        lockedCategory={category ? category.slug : null}
        initialCategories={selectedCategorySlugs || []}
        priceCeil={priceCeil}
        initialMaxPrice={Math.min(initialMaxPrice ?? priceCeil, priceCeil)}
      />

      {category ? (
        <ContentBlocks blocks={category.blocks} />
      ) : (
        <>
          <ContentBlocks blocks={introBlocks} />
          {comparison ? <ProductComparisonTable {...comparison} /> : null}
          <ContentBlocks blocks={pricingBlocks} />
        </>
      )}
    </main>
  );
}
