import { getSettings } from "@/lib/settings";
import { getSiteCategories, buildCategoryTree, categoryScopes, isInFilters } from "@/lib/categories";
import { productCategoryIds } from "@/lib/productUrl";
import { getPublishedProducts } from "@/lib/products";
import { pageMetadata } from "@/lib/metadata";
import { buildFaqJsonLd } from "@/lib/schema";
import HomeShopHero, { HomeTools } from "@/components/HomeShopHero";
import TechPromise from "@/components/TechPromise";
import HomeUsage from "@/components/HomeUsage";
import HomeRayons from "@/components/HomeRayons";
import HomeStory from "@/components/HomeStory";
import ProductGrid from "@/components/ProductGrid";
import TrustBadges from "@/components/TrustBadges";
import TestimonialsSection from "@/components/TestimonialsSection";
import ContentBlocks from "@/components/ContentBlocks";
import Link from "next/link";
import { ChevronRightIcon } from "@/components/Icons";

// Sans ça, Next.js peut figer cette page au moment du build sur Vercel : un produit ou un
// article publié ensuite depuis l'admin n'apparaîtrait qu'après un nouveau déploiement.
export const revalidate = 60;

export async function generateMetadata() {
  const [seo, content] = await Promise.all([getSettings("seo"), getSettings("content")]);
  // Image de partage : celle des réglages SEO, sinon la photo du hero (un lien partagé sur
  // WhatsApp / Facebook / un forum s'affiche alors toujours avec un visuel).
  const shareImage = seo.ogImage || content.heroBackgroundImage?.url || content.heroImage?.url;
  return pageMetadata("/", {
    title: "Caméra de chasse 4G et solaire sans abonnement",
    description:
      "WildTrail, marque française de caméras de chasse 4G, solaires et Wi-Fi testées en forêt. Vision nocturne no-glow, garantie 2 ans, SAV en France.",
    images: shareImage ? [shareImage] : undefined,
  });
}

// "42 rue X 85500 Les Herbiers" → PostalAddress structurée (format attendu par Google).
// Si l'adresse saisie ne contient pas de code postal à 5 chiffres, on la laisse en texte brut.
function toPostalAddress(raw) {
  if (!raw) return undefined;
  const m = String(raw).trim().match(/^(.*?)[,\s]+(\d{5})\s+(.+)$/);
  if (!m) return raw;
  return {
    "@type": "PostalAddress",
    streetAddress: m[1].trim(),
    postalCode: m[2],
    addressLocality: m[3].trim().replace(/\b\p{L}/gu, (c) => c.toUpperCase()),
    addressCountry: "FR",
  };
}

export default async function HomePage() {
  const [content, categories, allProducts, seo, legal] = await Promise.all([
    getSettings("content"),
    getSiteCategories(),
    getPublishedProducts(),
    getSettings("seo"),
    getSettings("legal"),
  ]);

  // Rangées complètes de 4 sur l'accueil (le lien "Voir toute la gamme" mène au reste).
  // Produits phares : d'abord ceux cochés « Best-seller » (les seuls à porter le badge), puis le
  // reste du catalogue pour compléter une rangée de 4 (ou 8) — le badge reste rare, l'accueil plein.
  const flagged = allProducts.filter((p) => p.isBestSeller);
  // Complément pris hors catégories retirées des filtres (ex : accessoires, cartes SD).
  const listedSlugs = new Set(categories.filter(isInFilters).map((c) => c.slug));
  const featuredPool = [
    ...flagged,
    ...allProducts.filter((p) => !p.isBestSeller && productCategoryIds(p).some((c) => listedSlugs.has(c))),
  ];
  const bestSellers = featuredPool.slice(0, 6);

  // Note globale affichée dans le hero : moyenne pondérée des VRAIS avis de toutes les fiches
  // produit (rien d'inventé — si aucun avis, la ligne n'est pas affichée).
  const reviewTotals = allProducts.reduce(
    (acc, p) => {
      const c = p.rating?.count || 0;
      return { count: acc.count + c, sum: acc.sum + c * (p.rating?.average || 0) };
    },
    { count: 0, sum: 0 }
  );
  const globalRating = reviewTotals.count
    ? { count: reviewTotals.count, average: reviewTotals.sum / reviewTotals.count }
    : null;

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "";

  // Rayons de l'accueil + photo de couverture (1re photo produit du rayon, sous-catégories comprises).
  const rayons = buildCategoryTree(categories);
  const scopes = categoryScopes(categories);
  const firstImage = (p) => p.images?.find((i) => i.url && i.type !== "video")?.url;
  const rayonCovers = Object.fromEntries(
    rayons.map((r) => [
      r.slug,
      firstImage(allProducts.find((p) => firstImage(p) && productCategoryIds(p).some((c) => scopes[r.slug].includes(c))) || {}),
    ])
  );

  // Rangée « promotions » : produits avec un prix barré, plus grosse économie d'abord.
  const promos = allProducts
    .filter((p) => p.compareAtPrice > p.price)
    .sort((a, b) => b.compareAtPrice - b.price - (a.compareAtPrice - a.price))
    .slice(0, 6);

  // Version machine-readable des signaux de confiance affichés dans la section "Expertise &
  // Confiance" — uniquement des faits réels (coordonnées saisies dans l'admin, note calculée à
  // partir des vrais avis) : jamais de champ inventé pour remplir le schema.
  // Pas d'aggregateRating ici : Google ne retient pas les notes auto-déclarées par l'entreprise
  // elle-même à ce niveau — seules celles portées par chaque Product (déjà en place) sont valides.
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    name: seo.siteTitle,
    url: siteUrl || undefined,
    // Le vrai logo de marque (Admin → Réglages → Contenu), pas l'image de partage réseaux sociaux :
    // c'est ce champ que Google utilise pour associer un logo à l'entreprise (bandeau de résultats,
    // Knowledge Panel). Repli sur ogImage tant qu'aucun logo n'a été envoyé.
    logo: content.logoImage?.url || seo.ogImage || undefined,
    email: legal.email || undefined,
    telephone: legal.phone || undefined,
    address: toPostalAddress(legal.address),
  };

  // WebSite : aide Google à afficher "WildTrail" comme nom du site au-dessus du lien dans les
  // résultats (au lieu du domaine brut).
  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: seo.siteTitle,
    url: siteUrl || undefined,
    inLanguage: "fr-FR",
  };

  // Bloc de texte long en bas de l'accueil : masqué par défaut (Admin → Contenu → « Contenu bas de
  // page d'accueil »). La FAQ structurée n'est publiée que si le texte est visible (règle Google).
  const showHomeBlocks = content.homeBlocksVisible === true;
  const faqJsonLd = showHomeBlocks ? buildFaqJsonLd(content.homeBlocks) : null;

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }} />
      {faqJsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      ) : null}

      <HomeShopHero content={content} rating={globalRating} />

      <HomeRayons rayons={rayons} covers={rayonCovers} title={content.homeRayonsTitle || "Nos rayons"} />

      <HomeTools content={content} />

      {promos.length ? (
        <div className="container">
          <section className="home-rail">
            <div className="home-rail-head">
              <h2 className="home-rail-title">Nos promotions</h2>
              <Link href="/produits" className="home-rail-link">
                Voir tout <ChevronRightIcon />
              </Link>
            </div>
            <ProductGrid products={promos} className="cols-6" />
          </section>
        </div>
      ) : null}

      <div className="container">
        <section className="home-rail">
          <div className="home-rail-head">
            <h2 className="home-rail-title">{content.homeBestTitle || content.bestSellersTitle || "Nos best-sellers"}</h2>
            <Link href="/produits" className="home-rail-link">
              Voir tout <ChevronRightIcon />
            </Link>
          </div>
          {bestSellers.length ? (
            <ProductGrid products={bestSellers} className="cols-6" />
          ) : (
            <p style={{ color: "var(--ink-soft)" }}>Aucun produit en vedette pour le moment.</p>
          )}
        </section>
      </div>

      <TrustBadges items={content.trustBadges} />

      <HomeUsage content={content} categories={categories} />

      <TechPromise items={content.homeFeatures?.length ? content.homeFeatures : content.features} />

      <TestimonialsSection
        title={content.testimonialsTitle}
        rating={content.testimonialsRating}
        testimonials={content.testimonials}
      />

      <HomeStory content={content} fallbackImage={content.heroBackgroundImage} />

      {showHomeBlocks ? (
        <div className="container">
          <ContentBlocks blocks={content.homeBlocks} />
        </div>
      ) : null}
    </main>
  );
}
