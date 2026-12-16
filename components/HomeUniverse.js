import Link from "@/components/LocaleLink";
import Image from "next/image";
import ProductCarousel from "./ProductCarousel";
import { t } from "@/lib/i18n/server";

/**
 * Bloc « univers » de l'accueil (structure soldat.fr / surplus-militaires.fr) : titre centré,
 * court texte, tuiles des sous-catégories (photo produit + nom), puis carrousel des produits.
 */
export default function HomeUniverse({ category, subs, products }) {
  if (!products.length) return null;
  return (
    <section className="container home-universe">
      <h2 className="home-section-title">{category.name}</h2>
      {category.intro ? <p className="home-universe-intro">{category.intro}</p> : null}
      {subs.length ? (
        <div className="universe-tiles">
          {subs.map((s) => (
            <Link key={s.slug} href={`/produits/${s.slug}`} className="universe-tile">
              <span className="universe-tile-img">
                {s.cover ? <Image src={s.cover} alt="" fill sizes="(max-width: 960px) 45vw, 200px" /> : null}
              </span>
              <span className="universe-tile-name">{s.name}</span>
            </Link>
          ))}
        </div>
      ) : null}
      <ProductCarousel products={products} />
      <div className="home-universe-more">
        <Link href={`/produits/${category.slug}`} className="btn btn-primary">
          {t("Tout voir : {name}", { name: category.name })}
        </Link>
      </div>
    </section>
  );
}
