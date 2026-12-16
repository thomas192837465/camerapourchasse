import Link from "@/components/LocaleLink";
import { cloudinaryTransform } from "@/lib/cloudinaryUrl";
import { t } from "@/lib/i18n/server";

/**
 * « Nos rayons » de l'accueil, façon magasin spécialiste (14/12/2026) : une rangée de tuiles
 * carrées, photo sur fond clair et nom du rayon dessous. Photo : celle du rayon dans l'admin,
 * sinon la première photo produit du rayon (`covers`). Affiché dès qu'il y a 2 rayons.
 */
export default function HomeRayons({ rayons, covers = {}, title: titleProp }) {
  const title = titleProp || t("Nos rayons");
  if (rayons.length < 2) return null;

  return (
    <div className="container">
      <section className="home-rayons">
        <h2 className="home-rail-title">{title}</h2>
        <div className="rayons-tiles">
          {rayons.map((rayon) => {
            const img = rayon.image?.url || covers[rayon.slug];
            return (
              <Link key={rayon.slug} href={`/produits/${rayon.slug}`} className="rayon-tile">
                <span className="rayon-tile-media">
                  {img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cloudinaryTransform(img, "w_400,h_400,c_pad,b_white,q_auto,f_auto")} alt="" loading="lazy" />
                  ) : null}
                </span>
                <span className="rayon-tile-name">{rayon.name}</span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
