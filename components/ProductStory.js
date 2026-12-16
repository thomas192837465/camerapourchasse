import Image from "next/image";
import Link from "@/components/LocaleLink";
import FeatureIcon from "./FeatureIcon";
import { t } from "@/lib/i18n/server";

const isLifestyle = (img) => img?.url?.includes("/demo-photos/s/");

// Partie basse de la fiche produit (v4, 15/12) : description + avantages à icônes, photos en
// situation, usages en cartes, conseils en étapes, fiche technique, FAQ. Une idée par section,
// beaucoup d'air : jamais deux blocs de texte denses côte à côte.
export default function ProductStory({ product, content, faq = [] }) {
  const c = content || {};
  const specs = (product.specs || []).filter((s) => s.label && s.value);
  const life = (product.images || []).filter(isLifestyle);
  const [hero, ...more] = life;
  const mosaic = more.slice(0, 3);
  // Sans photo en situation, la photo principale du produit (fond clair) tient la place à droite :
  // la description ne reste jamais seule, collée à gauche.
  const pack = hero ? null : (product.images || []).find((img) => img?.url);
  const media = hero || pack;
  const questions = [...(c.faq || []), ...faq].filter((f) => f.question && f.answer);
  const uses = c.uses || [];
  const tips = c.tips || [];

  return (
    <div className="pst">
      <section className={`container pst-desc${media ? "" : " pst-desc--solo"}`}>
        <div className="pst-desc-text">
          <h2 className="pst-h2">{t("Description")}</h2>
          <p className="pst-lead">{c.intro || product.description}</p>
          {product.features?.length ? (
            <ul className="pst-perks">
              {product.features.map((f, i) => (
                <li key={f}>
                  <span className="pst-perk-ic">
                    <FeatureIcon text={product._frFeatures?.[i] || f} />
                  </span>
                  {f}
                </li>
              ))}
            </ul>
          ) : null}
          {c.forWho ? (
            <p className="pst-forwho">
              <strong>{t("Pour qui ?")}</strong> {c.forWho}
            </p>
          ) : null}
        </div>
        {media ? (
          <div className={`pst-desc-media${pack ? " pst-desc-media--pack" : ""}`}>
            <Image src={media.url} alt={media.alt || product.name} fill sizes="(max-width: 900px) 100vw, 500px" style={{ objectFit: pack ? "contain" : "cover" }} />
          </div>
        ) : null}
      </section>

      {mosaic.length >= 2 ? (
        <section className="container pst-mosaic" data-count={mosaic.length}>
          {mosaic.map((img) => (
            <figure key={img.url}>
              <Image src={img.url} alt={img.alt || product.name} fill sizes="(max-width: 900px) 100vw, 400px" style={{ objectFit: "cover" }} />
            </figure>
          ))}
        </section>
      ) : null}

      {uses.length ? (
        <section className="pst-band">
          <div className="container">
            <h2 className="pst-h2">{t("À quoi il sert")}</h2>
            <div className="pst-cards" data-count={uses.length}>
              {uses.map((u, i) => (
                <article key={u.title} className="pst-card">
                  <span className="pst-card-ic">
                    <FeatureIcon text={c._frUses?.[i] ? `${c._frUses[i].title} ${c._frUses[i].text}` : `${u.title} ${u.text}`} />
                  </span>
                  <h3>{u.title}</h3>
                  <p>{u.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {tips.length ? (
        <section className="container pst-steps-wrap">
          <h2 className="pst-h2">{t("Nos conseils")}</h2>
          <ol className="pst-steps" data-count={tips.length}>
            {tips.map((tip, i) => (
              <li key={tip.title}>
                <span className="pst-step-n">{i + 1}</span>
                <h3>{tip.title}</h3>
                <p>{tip.text}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {specs.length ? (
        <section className="container pst-specs">
          <h2 className="pst-h2">{t("Caractéristiques")}</h2>
          <dl>
            {specs.map((s) => (
              <div key={s.label}>
                <dt>{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {questions.length ? (
        <section className="container pst-faq2" id="faq">
          <div className="ps-faq">
            <div className="ps-faq-head">
              <h2 className="ps-title">{t("Questions fréquentes")}</h2>
              <p>{t("Une autre question sur ce produit, une taille ou une livraison ? Écrivez-nous, nous répondons par e-mail.")}</p>
              <Link href="/contact" className="hs-btn">
                {t("Nous contacter")}
              </Link>
            </div>
            <div className="ps-faq-list">
              {questions.map((f) => (
                <details key={f.question} className="guide-faq-item">
                  <summary>{f.question}</summary>
                  <p>{f.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
