import Link from "next/link";
import { cloudinaryTransform } from "@/lib/cloudinaryUrl";
import { ChevronRightIcon } from "./Icons";

/**
 * « Nos rayons » sur l'accueil : une tuile par rayon (catégorie sans parent), avec ses
 * sous-catégories et le nombre de produits. N'apparaît que si au moins un rayon a des
 * sous-catégories : tant que le catalogue est plat, l'accueil reste comme avant.
 */
export default function HomeRayons({ rayons, counts = {}, title = "Nos rayons" }) {
  if (!rayons.some((r) => r.children?.length)) return null;

  return (
    <div className="container">
      <section className="section home-rayons" style={{ paddingTop: 48 }}>
        <h2 className="section-title">{title}</h2>
        <div className="rayons-grid">
          {rayons.map((rayon) => (
            <article key={rayon.slug} className="rayon-card">
              <Link href={`/produits/${rayon.slug}`} className="rayon-card-media" tabIndex={-1} aria-hidden="true">
                {rayon.image?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cloudinaryTransform(rayon.image.url, "w_640,h_400,c_fill,q_auto,f_auto")} alt="" loading="lazy" />
                ) : null}
              </Link>
              <div className="rayon-card-body">
                <h3>
                  <Link href={`/produits/${rayon.slug}`}>{rayon.name}</Link>
                </h3>
                {counts[rayon.slug] ? (
                  <p className="rayon-card-count">
                    {counts[rayon.slug]} produit{counts[rayon.slug] > 1 ? "s" : ""}
                  </p>
                ) : null}
                {rayon.children?.length ? (
                  <ul>
                    {rayon.children.slice(0, 5).map((sub) => (
                      <li key={sub.slug}>
                        <Link href={`/produits/${sub.slug}`}>{sub.name}</Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <Link href={`/produits/${rayon.slug}`} className="rayon-card-link">
                  Voir le rayon <ChevronRightIcon />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
