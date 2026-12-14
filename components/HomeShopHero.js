import Link from "next/link";
import Image from "next/image";
import { StarIcon } from "./Icons";

/**
 * Haut de l'accueil « magasin » (direction 1, 14/12/2026) : une grande bannière (photo terrain de
 * l'admin + titre, sous-titre, bouton) et deux tuiles à côté.
 * Tuiles : `content.homeTiles` ([{ eyebrow, title, href }]) si renseigné, sinon le guide de choix
 * (bouton secondaire de l'admin) et les guides du blog.
 */
export default function HomeShopHero({ content, rating }) {
  const bgImage = content.heroBackgroundImage?.url || content.heroImage?.url;
  const title = content.homeHeroTitle || content.heroTitle;
  const subtitle = content.homeHeroSubtitle || content.heroSubtitle;
  const tiles = content.homeTiles?.length
    ? content.homeTiles.slice(0, 2)
    : [
        content.heroSecondaryText
          ? { eyebrow: "Guide de choix", title: content.heroSecondaryText, href: content.heroSecondaryHref || "/produits" }
          : null,
        { eyebrow: "Conseils", title: "Guides d'achat et comparatifs", href: "/blog" },
      ].filter(Boolean);

  return (
    <section className="container shop-hero">
      <div className="shop-hero-banner">
        {bgImage ? (
          <Image
            className="shop-hero-bg"
            src={bgImage}
            alt={content.heroBackgroundImage?.alt || ""}
            fill
            sizes="(max-width: 960px) 100vw, 66vw"
            priority
          />
        ) : null}
        <span className="shop-hero-shade" aria-hidden="true" />
        <div className="shop-hero-content">
          {content.heroEyebrow ? <p className="shop-hero-eyebrow">{content.heroEyebrow}</p> : null}
          <h1>{title}</h1>
          {subtitle ? <p className="shop-hero-sub">{subtitle}</p> : null}
          <Link href="/produits" className="btn btn-accent btn-lg">
            {content.homeHeroButton || content.heroButtonText || "Voir le catalogue"}
          </Link>
          {rating?.count ? (
            <p className="shop-hero-proof">
              <span aria-hidden="true">
                {[1, 2, 3, 4, 5].map((n) => (
                  <StarIcon key={n} />
                ))}
              </span>
              <strong>{rating.average.toFixed(1).replace(".", ",")}/5</strong>
              <span>· {rating.count} avis clients vérifiés</span>
            </p>
          ) : null}
        </div>
      </div>
      <div className="shop-hero-tiles">
        {tiles.map((tile, i) => (
          <Link key={i} href={tile.href || "/produits"} className={`shop-hero-tile${i === 0 ? " shop-hero-tile--dark" : ""}`}>
            {tile.eyebrow ? <span className="shop-hero-tile-eyebrow">{tile.eyebrow}</span> : null}
            <span className="shop-hero-tile-title">{tile.title}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
