import Link from "@/components/LocaleLink";
import ProductInteractive from "./ProductInteractive";
import ProductCarousel from "./ProductCarousel";
import ContentBlocks from "./ContentBlocks";
import TestimonialsSection from "./TestimonialsSection";
import { ProductKeyStats, ProductReviews, ProductBrandPromise, ProductFaq, ProductFinalCta } from "./ProductSections";
import { productPath } from "@/lib/productUrl";
import ProductGallery from "./ProductGallery";
import ProductBuyBox from "./ProductBuyBox";
import ProductStory from "./ProductStory";
import { t, lp } from "@/lib/i18n/server";

export default function ProductDetail({ story, bundleProducts = [], product, category, categoryPath, related, siteName, siteUrl = "", bundle, testimonials, trustBadges, brandPoints, contactEmail, qtyTiers, promo, texts = {}, listingLabel = t("Nos caméras") }) {
  const productUrl = `${siteUrl}${lp(productPath(product))}`;
  const faq = [...(story?.faq || []), ...(product.faq || [])].filter((f) => f.question && f.answer);
  // Produits du catalogue (hors caméras Shopify) : nouvelle fiche (galerie, choix taille/couleur, guide).
  const isCatalog = Boolean(product.options);
  // Données structurées : avis de clients WildTrail uniquement (Google interdit d'y reprendre les
  // avis venus d'un autre site, comme ceux importés du fournisseur).
  const validReviews = (product.reviews || []).filter((r) => r.name && r.text && r.source !== "external");
  const featuredImage = product.seo?.featuredImage?.url;
  const galleryImages = (product.images || []).filter((i) => i.url && i.type !== "video").map((i) => i.url);
  const jsonLdImages = featuredImage ? [featuredImage, ...galleryImages.filter((u) => u !== featuredImage)] : galleryImages;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.shortDescription || product.description,
    image: jsonLdImages,
    sku: product.sku || product.id,
    brand: { "@type": "Brand", name: siteName },
    url: productUrl,
    offers: {
      "@type": "Offer",
      priceCurrency: "EUR",
      price: product.price,
      url: productUrl,
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: siteName },
      // Politique de retour = droit de rétractation légal de 14 jours (voir CGV, article 6),
      // frais de retour à la charge du client. Recommandé par Google pour les fiches marchandes.
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "FR",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 14,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
      },
      availability:
        product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
    aggregateRating: validReviews.length
      ? {
          "@type": "AggregateRating",
          ratingValue: Math.round((validReviews.reduce((s, r) => s + Number(r.rating || 0), 0) / validReviews.length) * 10) / 10,
          reviewCount: validReviews.length,
        }
      : undefined,
    review: validReviews.length
      ? validReviews.map((r) => ({
          "@type": "Review",
          author: { "@type": "Person", name: r.name },
          reviewRating: { "@type": "Rating", ratingValue: r.rating || 0, bestRating: 5 },
          reviewBody: r.text,
        }))
      : undefined,
  };

  const breadcrumbItems = [
    { name: t("Accueil"), url: `${siteUrl}${lp("/")}` },
    { name: listingLabel, url: `${siteUrl}${lp("/produits")}` },
    ...(categoryPath || (category ? [category] : [])).map((c) => ({ name: c.name, url: `${siteUrl}${lp(`/produits/${c.slug}`)}` })),
    { name: product.name, url: productUrl },
  ];

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbItems.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };

  const faqJsonLd = faq.length
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faq.map((f) => ({
          "@type": "Question",
          name: f.question,
          acceptedAnswer: { "@type": "Answer", text: f.answer },
        })),
      }
    : null;

  return (
    <>
      <main className="container">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
        {faqJsonLd ? (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
        ) : null}

        <nav className="breadcrumb" aria-label={t("Fil d'Ariane")}>
          <Link href="/">{t("Accueil")}</Link>
          <span className="sep">/</span>
          <Link href="/produits">{listingLabel}</Link>
          {(categoryPath || (category ? [category] : [])).map((c) => (
            <span key={c.slug} className="breadcrumb-step">
              <span className="sep">/</span>
              <Link href={`/produits/${c.slug}`}>{c.name}</Link>
            </span>
          ))}
          <span className="sep">/</span>
          <span className="current">{product.name}</span>
        </nav>

        {isCatalog ? (
          <section className="pdp">
            <ProductGallery
              images={product.images}
              colors={product.options?.colors || []}
              name={product.name}
              badges={product.compareAtPrice > product.price ? [`-${Math.round((1 - product.price / product.compareAtPrice) * 100)} %`] : []}
            />
            <ProductBuyBox product={product} qtyTiers={qtyTiers} texts={texts} bundle={bundleProducts} sizeGuide={story?.sizeGuide} />
          </section>
        ) : (
          <ProductInteractive product={product} bundle={bundle} trustBadges={trustBadges} qtyTiers={qtyTiers} promo={promo} texts={texts} />
        )}
      </main>

      {isCatalog ? (
        <>
          <ProductStory product={product} content={story} faq={product.faq || []} />
          {/* Avis clients (et avis externes importés du fournisseur), cible du lien « avis » de l'achat. */}
          <ProductReviews product={product} T={texts} />
        </>
      ) : (
        <>
          <ProductKeyStats product={product} T={texts} />

          {product.blocks?.length ? (
            <div className="container">
              <ContentBlocks blocks={product.blocks} />
            </div>
          ) : null}

          <ProductReviews product={product} T={texts} />

          <ProductBrandPromise points={brandPoints} T={texts} />

          <ProductFaq faq={faq} contactEmail={contactEmail} T={texts} />

          <ProductFinalCta product={product} T={texts} />
        </>
      )}

      {related.length ? (
        <section className="section">
          <div className="container">
            <h2 className="reco-title">{texts.relatedTitle || t("Vous pourriez aussi aimer")}</h2>
            <ProductCarousel products={related} />
          </div>
        </section>
      ) : null}

      {!validReviews.length && !isCatalog ? (
        <TestimonialsSection title={testimonials?.title} rating={testimonials?.rating} testimonials={testimonials?.items} />
      ) : null}
    </>
  );
}
