import Link from "next/link";
import Image from "next/image";
import ProductCard from "./ProductCard";

/**
 * Rangée « catégorie » de l'accueil : grande photo d'ambiance cliquable + 4 produits en grille.
 * Le côté de la photo alterne d'une rangée à l'autre.
 */
export default function HomeCategoryRow({ category, products, reverse = false }) {
  if (!products.length) return null;
  return (
    <section className={`container home-catrow${reverse ? " home-catrow--reverse" : ""}`}>
      <Link href={`/produits/${category.slug}`} className="home-catrow-hero">
        {category.image?.url ? <Image src={category.image.url} alt="" fill sizes="(max-width: 900px) 100vw, 380px" /> : null}
        <span className="home-catrow-text">
          <span className="home-catrow-title">{category.name}</span>
          {category.intro ? <span className="home-catrow-intro">{category.intro}</span> : null}
          <span className="home-catrow-cta">Voir la catégorie →</span>
        </span>
      </Link>
      <div className="home-catrow-grid">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}
