import Link from "@/components/LocaleLink";
import FilterableResults from "./FilterableResults";
import ContentBlocks from "./ContentBlocks";
import CategoryGuide from "./CategoryGuide";
import ProductComparisonTable from "./ProductComparisonTable";
import { buildFaqJsonLd } from "@/lib/schema";
import { renderRichText } from "@/lib/richText";
import { isInFilters, buildCategoryTree, categoryScopes } from "@/lib/categories";
import { cloudinaryTransform } from "@/lib/cloudinaryUrl";
import { t, lp } from "@/lib/i18n/server";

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
  listingLabel = t("Nos caméras"),
  initialMaxPrice,
  allLabel = t("Toutes nos caméras"),
}) {
  const breadcrumbJsonLd = category
    ? {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: t("Accueil"), item: `${siteUrl}${lp("/")}` },
          { "@type": "ListItem", position: 2, name: listingLabel, item: `${siteUrl}${lp("/produits")}` },
          ...[...ancestors, category].map((c, i) => ({
            "@type": "ListItem",
            position: 3 + i,
            name: c.name,
            item: `${siteUrl}${lp(`/produits/${c.slug}`)}`,
          })),
        ],
      }
    : null;

  // Sur la fiche catégorie, la FAQ vient des blocs de la catégorie ; sur le catalogue racine,
  // des deux blocs de contenu SEO ajoutés autour du tableau comparatif.
  const faqJsonLd = category ? buildFaqJsonLd(category.blocks) : buildFaqJsonLd([...(introBlocks || []), ...(pricingBlocks || [])]);

  // Familles proposées dans la barre du catalogue : les catégories racines seulement.
  const filterCategories = buildCategoryTree(categories.filter(isInFilters)).map((root) => ({ ...root, children: undefined }));
  const showTiles = subcategories.length > 0 && !category?.hideSubcategories;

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
          <Link href="/">{t("Accueil")}</Link>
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

      {showTiles ? (
        <nav className="subcategory-tiles" aria-label={t("Sous-catégories de {name}", { name: category?.name || title })}>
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
        subLinks={showTiles ? subcategories.map(({ slug, name }) => ({ slug, name })) : []}
        categories={filterCategories}
        scopes={categoryScopes(categories)}
        allLabel={allLabel}
        products={products}
        lockedCategory={category ? category.slug : null}
        initialCategories={selectedCategorySlugs || []}
        initialMaxPrice={initialMaxPrice}
      />

      {category ? (
        <CategoryGuide
          blocks={category.blocks}
          name={category.name}
          image={category.image?.url || [...ancestors].reverse().find((a) => a.image?.url)?.image?.url}
        />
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
