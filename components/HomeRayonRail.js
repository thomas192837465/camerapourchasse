import Link from "@/components/LocaleLink";
import Image from "next/image";
import ProductCarousel from "./ProductCarousel";
import { t } from "@/lib/i18n/server";

/**
 * Bloc d'un rayon sur l'accueil (structure « magasin spécialiste ») : un titre centré, une tuile
 * visuelle du rayon à gauche (photo + nom + lien) puis le carrousel de ses produits.
 */
export default function HomeRayonRail({ rayon, products, cover }) {
  if (!products.length) return null;
  return (
    <section className="container home-section">
      <h2 className="home-section-title">{rayon.name}</h2>
      <div className="rayon-rail">
        <Link href={`/produits/${rayon.slug}`} className="rayon-rail-cover">
          {cover ? <Image src={cover} alt="" fill sizes="(max-width: 960px) 100vw, 280px" /> : null}
          <span className="rayon-rail-shade" aria-hidden="true" />
          <span className="rayon-rail-label">
            <strong>{rayon.name}</strong>
            <span>{t("Voir la catégorie →")}</span>
          </span>
        </Link>
        <ProductCarousel products={products} />
      </div>
    </section>
  );
}

/** Deux grandes bannières côte à côte vers des rayons (photo + titre + accroche). */
export function HomeDuoBanners({ items }) {
  if (items.length < 2) return null;
  return (
    <section className="container home-duo">
      {items.slice(0, 2).map((it) => (
        <Link key={it.href} href={it.href} className="home-duo-item">
          {it.image ? <Image src={it.image} alt="" fill sizes="(max-width: 960px) 100vw, 50vw" /> : null}
          <span className="home-duo-shade" aria-hidden="true" />
          <span className="home-duo-text">
            <strong>{it.title}</strong>
            {it.text ? <span>{it.text}</span> : null}
          </span>
        </Link>
      ))}
    </section>
  );
}
