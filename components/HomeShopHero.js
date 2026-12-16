import Link from "@/components/LocaleLink";
import Image from "next/image";
import { StarIcon } from "./Icons";
import { t, getLang } from "@/lib/i18n/server";
import { LANG_INFO } from "@/lib/i18n/config";

/**
 * Haut de l'accueil « magasin » (direction 1, 14/12/2026) : une grande bannière (photo terrain de
 * l'admin + titre, sous-titre, bouton) et deux tuiles à côté.
 * Tuiles : `content.homeTiles` ([{ eyebrow, title, href }]) si renseigné, sinon le guide de choix
 * (bouton secondaire de l'admin) et les guides du blog.
 */
export function homeTools(content) {
  if (content.homeTiles?.length) return content.homeTiles.slice(0, 3);
  return [
    content.heroSecondaryText
      ? { eyebrow: t("Guide de choix"), title: content.heroSecondaryText, href: content.heroSecondaryHref || "/produits", cta: t("Je choisis") }
      : null,
    // Le blog n'existe qu'en français.
    getLang() === "fr" ? { eyebrow: t("Conseils"), title: t("Guides d'achat et comparatifs"), href: "/blog", cta: t("Lire les guides") } : null,
    { eyebrow: t("Une question ?"), title: t("On vous conseille avant l'achat"), href: "/contact", cta: t("Nous écrire") },
  ].filter(Boolean);
}

export function HomeTools({ content }) {
  const tools = homeTools(content);
  return (
    <div className="container">
      <section className="home-tools">
        {tools.map((tile, i) => (
          <Link key={i} href={tile.href || "/produits"} className={`home-tool${i === 0 ? " home-tool--dark" : ""}`}>
            {tile.eyebrow ? <span className="shop-hero-tile-eyebrow">{tile.eyebrow}</span> : null}
            <span className="shop-hero-tile-title">{tile.title}</span>
            <span className="home-tool-cta">{tile.cta || t("Découvrir")} →</span>
          </Link>
        ))}
      </section>
    </div>
  );
}

export default function HomeShopHero({ content, rating }) {
  const bgImage = content.heroBackgroundImage?.url || content.heroImage?.url;
  const title = content.homeHeroTitle || content.heroTitle;
  const subtitle = content.homeHeroSubtitle || content.heroSubtitle;

  return (
    <section className="container shop-hero">
      <div className="shop-hero-banner">
        {bgImage ? (
          <Image
            className="shop-hero-bg"
            src={bgImage}
            alt={content.heroBackgroundImage?.alt || ""}
            fill
            sizes="100vw"
            priority
          />
        ) : null}
        <span className="shop-hero-shade" aria-hidden="true" />
        <div className="shop-hero-content">
          {content.heroEyebrow ? <p className="shop-hero-eyebrow">{content.heroEyebrow}</p> : null}
          <h1>{title}</h1>
          {subtitle ? <p className="shop-hero-sub">{subtitle}</p> : null}
          <Link href="/produits" className="btn btn-accent btn-lg">
            {content.homeHeroButton || content.heroButtonText || t("Voir le catalogue")}
          </Link>
          {rating?.count ? (
            <p className="shop-hero-proof">
              <span aria-hidden="true">
                {[1, 2, 3, 4, 5].map((n) => (
                  <StarIcon key={n} />
                ))}
              </span>
              <strong>{rating.average.toLocaleString(LANG_INFO[getLang()]?.intl || "fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}/5</strong>
              <span>· {rating.count > 1 ? t("{n} avis clients vérifiés", { n: rating.count }) : t("{n} avis client vérifié", { n: rating.count })}</span>
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
