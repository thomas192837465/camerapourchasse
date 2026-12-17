import { getSettings } from "@/lib/i18n/data";
import { getSiteCategories, buildCategoryTree, categoryScopes, isInFilters } from "@/lib/i18n/data";
import { productCategoryIds } from "@/lib/productUrl";
import { getPublishedProducts } from "@/lib/i18n/data";
import { pageMetadata } from "@/lib/metadata";
import { buildFaqJsonLd } from "@/lib/schema";
import HomeShopHero from "@/components/HomeShopHero";
import HomeHeroSlider from "@/components/HomeHeroSlider";
import ProductCarousel from "@/components/ProductCarousel";
import ContentBlocks from "@/components/ContentBlocks";
import { HomeFamilies, HomeSpotlight, HomeAbout, HomeGuides, HomeFaq, HOME_FAQ } from "@/components/HomeSections";
import { getPublishedPosts } from "@/lib/i18n/data";
import HomeHoliday, { isHolidaySeason } from "@/components/HomeHoliday";
import { setLang, t, lp } from "@/lib/i18n/server";
import { LANG_INFO } from "@/lib/i18n/config";

// Sans ça, Next.js peut figer cette page au moment du build sur Vercel : un produit ou un
// article publié ensuite depuis l'admin n'apparaîtrait qu'après un nouveau déploiement.
export const revalidate = 60;

export async function generateMetadata({ params }) {
  setLang((await params).lang);
  const [seo, content] = await Promise.all([getSettings("seo"), getSettings("content")]);
  // Image de partage : celle des réglages SEO, sinon la photo du hero (un lien partagé sur
  // WhatsApp / Facebook / un forum s'affiche alors toujours avec un visuel).
  const shareImage = seo.ogImage || content.heroBackgroundImage?.url || content.heroImage?.url;
  return pageMetadata("/", {
    title: t("Surplus militaire, équipement de chasse et outdoor"),
    description:
      t("Surplus militaire, chasse et outdoor : vestes, treillis, rangers, équipement tactique, survie, bivouac et camouflage. Livraison offerte."),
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

export default async function HomePage({ params }) {
  const { lang } = await params;
  setLang(lang);
  const [content, categories, allProducts, seo, legal, posts] = await Promise.all([
    getSettings("content"),
    getSiteCategories(),
    getPublishedProducts(),
    getSettings("seo"),
    getSettings("legal"),
    getPublishedPosts().catch(() => []),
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
  const bestSellers = featuredPool.slice(0, 10);

  // Note globale affichée dans le hero : moyenne pondérée des VRAIS avis de toutes les fiches
  // produit (rien d'inventé — si aucun avis, la ligne n'est pas affichée).
  const reviewTotals = allProducts.reduce(
    (acc, p) => {
      // « avis clients vérifiés » : avis de clients WildTrail seulement, hors avis importés du fournisseur.
      const c = p.rating?.verifiedCount ?? p.rating?.count ?? 0;
      return { count: acc.count + c, sum: acc.sum + c * (p.rating?.verifiedAverage ?? p.rating?.average ?? 0) };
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

  // Un bloc « univers » par catégorie principale : sous-catégories en tuiles + produits.
  const universes = rayons
    .map((r) => ({
      category: r,
      subs: (r.children || [])
        .map((c) => ({
          slug: c.slug,
          name: c.name,
          cover: c.image?.url || firstImage(allProducts.find((p) => firstImage(p) && productCategoryIds(p).some((x) => scopes[c.slug].includes(x))) || {}),
        }))
        .filter((c) => c.cover),
      products: allProducts.filter((p) => productCategoryIds(p).some((c) => scopes[r.slug].includes(c))).slice(0, 12),
    }))
    .filter((u) => u.products.length);

  // Meilleures ventes : un produit de chaque univers d'abord (vitrine variée), puis les produits
  // cochés « Best-seller ».
  const mixedBest = [];
  for (const round of [0, 1]) {
    for (const u of universes) if (u.products[round] && !mixedBest.includes(u.products[round])) mixedBest.push(u.products[round]);
  }
  mixedBest.splice(12);

  // Accueil sans répétition : une grille de catégories (photos fal), les meilleures ventes, puis
  // 4 sélections seulement, sans tuiles et sans les produits déjà montrés plus haut.
  const homeCats = rayons.map((r) => ({
    slug: r.slug,
    name: r.name,
    cover: r.image?.url || universes.find((u) => u.category.slug === r.slug)?.subs[0]?.cover || "",
  }));
  const shown = new Set(mixedBest.map((p) => p.id));
  const featured = universes
    .map((u) => {
      const products = u.products.filter((p) => !shown.has(p.id)).slice(0, 4);
      products.forEach((p) => shown.add(p.id));
      return { ...u, products };
    })
    .filter((u) => u.products.length >= 4);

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
    url: siteUrl ? siteUrl + lp("/").replace(/\/$/, "") : undefined,
    inLanguage: LANG_INFO[lang]?.intl || "fr-FR",
  };

  // Bloc de texte long en bas de l'accueil : masqué par défaut (Admin → Contenu → « Contenu bas de
  // page d'accueil »). La FAQ structurée n'est publiée que si le texte est visible (règle Google).
  const showHomeBlocks = content.homeBlocksVisible === true;
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: HOME_FAQ.map((f) => ({ "@type": "Question", name: t(f.question), acceptedAnswer: { "@type": "Answer", text: t(f.answer) } })),
  };

  // Accueil v3 : familles en tuiles, 8 meilleures ventes, deux mises en avant (photo + 3 produits),
  // qui sommes-nous, guides, FAQ. Peu de produits, chacun montré une seule fois.
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const FAMILY_IMG = ["/demo-photos/cat/vetements-militaires.jpg", "/demo-photos/cat/equipement-tactique.jpg", "/demo-photos/cat/bivouac.jpg", "/demo-photos/cat/optique-cameras.jpg"];
  const families = (content.menuGroups || [])
    .map((g, i) => ({ label: g.label, image: FAMILY_IMG[i], categories: g.categories.map((s) => bySlug.get(s)).filter(Boolean) }))
    .filter((f) => f.categories.length);
  const best = (mixedBest.length ? mixedBest : bestSellers).slice(0, 8);
  const used = new Set(best.map((p) => p.id));
  const pick = (slugs, n = 3) => {
    const scope = new Set(slugs.flatMap((s) => scopes[s] || [s]));
    const out = allProducts.filter((p) => !used.has(p.id) && firstImage(p) && productCategoryIds(p).some((c) => scope.has(c))).slice(0, n);
    out.forEach((p) => used.add(p.id));
    return out;
  };
  // Produits choisis pour coller au texte de chaque mise en avant (repli : la catégorie).
  const prefer = (slugs, fallback) => {
    const out = slugs.map((s) => allProducts.find((p) => p.slug === s && !used.has(p.id))).filter(Boolean).slice(0, 3);
    out.forEach((p) => used.add(p.id));
    return out.length === 3 ? out : [...out, ...pick(fallback, 3 - out.length)];
  };
  const spotWear = prefer(["veste-softshell-tactique-a-capuche", "pantalon-cargo-tactique-ripstop", "rangers-desert-montantes", "chemise-de-combat-camouflage", "chaussures-tactiques-montantes"], ["vetements-militaires", "chaussures-militaires"]);
  const spotCamp = prefer(["tente-de-bivouac-1-place", "sac-de-couchage-deperlant-ultraleger", "kit-de-survie-13-en-1-avec-etui", "lampe-frontale-rechargeable-usb-c"], ["survie", "bivouac"]);
  const latestPosts = posts.slice(0, 3);

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }} />
      {faqJsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      ) : null}

      {content.homeSlides?.length ? <HomeHeroSlider slides={content.homeSlides} /> : <HomeShopHero content={content} rating={globalRating} />}

      {isHolidaySeason() ? <HomeHoliday
          tiers={content.qtyTiers || []}
          gifts={["veste-softshell-tactique-a-capuche", "rangers-desert-montantes", "kit-de-survie-13-en-1-avec-etui"].map((s) => allProducts.find((p) => p.slug === s)).filter(Boolean)}
        /> : null}

      {best.length ? (
        <section className="container home-section">
          <div className="hs-head hs-head--row">
            <div>
              <h2 className="hs-title">{content.homeBestTitle || t("Nos meilleures ventes")}</h2>
            </div>
            <a href={lp("/produits")} className="hs-link">{t("Tout le catalogue →")}</a>
          </div>
          <ProductCarousel products={best} />
        </section>
      ) : null}

      {families.length ? <HomeFamilies families={families} /> : null}


      {spotWear.length ? (
        <HomeSpotlight
          title={t("Une tenue qui tient la journée")}
          text={t("Vestes softshell, treillis ripstop, chemises de combat et rangers : des pièces solides pour marcher, travailler dehors ou partir à l'affût. Chaque fiche a son guide des tailles.")}
          image="/demo-photos/s/veste-softshell-tactique-a-capuche-shoot-1.jpg"
          href="/produits/vetements-militaires"
          cta={t("Voir les vêtements militaires")}
          products={spotWear}
        />
      ) : null}

      <HomeAbout />

      {spotCamp.length ? (
        <HomeSpotlight
          reverse
          title={t("Prêt pour la nuit dehors")}
          text={t("Tente, sac de couchage, lampe frontale, kit de survie et trousse de secours : de quoi partir léger et revenir sans mauvaise surprise. Nos guides vous aident à composer votre sac.")}
          image="/demo-photos/cat/survie.jpg"
          href="/produits/bivouac"
          cta={t("Voir le matériel de bivouac")}
          products={spotCamp}
        />
      ) : null}

      {/* Le blog n'existe qu'en français */}
      <HomeGuides posts={latestPosts} />

      <HomeFaq />

      {showHomeBlocks ? (
        <div className="container">
          <ContentBlocks blocks={content.homeBlocks} />
        </div>
      ) : null}
    </main>
  );
}
