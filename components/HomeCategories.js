import Link from "@/components/LocaleLink";
import Image from "next/image";
import { t } from "@/lib/i18n/server";

/** Grille « Nos catégories » de l'accueil : une photo d'ambiance par catégorie principale. */
export default function HomeCategories({ items }) {
  if (!items.length) return null;
  return (
    <section className="container home-section home-cats">
      <h2 className="home-section-title">{t("Nos catégories")}</h2>
      <div className="home-cats-grid">
        {items.map((c) => (
          <Link key={c.slug} href={`/produits/${c.slug}`} className="home-cat">
            {c.cover ? <Image src={c.cover} alt="" fill sizes="(max-width: 700px) 50vw, (max-width: 1100px) 33vw, 260px" /> : null}
            <span className="home-cat-name">{c.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
