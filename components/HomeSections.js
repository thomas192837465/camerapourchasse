import Link from "@/components/LocaleLink";
import Image from "next/image";
import BlogCard from "./BlogCard";
import { t, price } from "@/lib/i18n/server";
import { productPath } from "@/lib/productUrl";

const firstImage = (p) => p.images?.find((i) => i.url && i.type !== "video")?.url;

/** Les 4 grandes familles du menu, en grandes tuiles photo avec leurs catégories. */
export function HomeFamilies({ families }) {
  return (
    <section className="container hs-families">
      <div className="hs-head">
        <h2 className="hs-title">{t("Tout l'équipement, rangé par usage")}</h2>
      </div>
      <div className="hs-families-grid">
        {families.map((f) => (
          <div key={f.label} className="hs-family">
            {f.image ? <Image src={f.image} alt="" fill sizes="(max-width: 760px) 100vw, 25vw" style={{ objectFit: "cover" }} /> : null}
            <div className="hs-family-body">
              <h3>
                <Link href={`/produits/${f.categories[0].slug}`}>{f.label}</Link>
              </h3>
              <ul>
                {f.categories.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/produits/${c.slug}`}>{c.name}</Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function MiniProduct({ p }) {
  return (
    <Link href={productPath(p)} className="hs-mini">
      <span className="hs-mini-img">{firstImage(p) ? <Image src={firstImage(p)} alt="" fill sizes="96px" style={{ objectFit: "contain" }} /> : null}</span>
      <span className="hs-mini-text">
        <strong>{p.name}</strong>
        <span>{price(p.price)}</span>
      </span>
      <span className="hs-mini-arrow" aria-hidden="true">→</span>
    </Link>
  );
}

/** Grande photo + texte + 3 produits choisis : une mise en avant éditoriale, pas une grille. */
export function HomeSpotlight({ title, text, image, href, cta, products, reverse }) {
  return (
    <section className={`container hs-spot${reverse ? " hs-spot--reverse" : ""}`}>
      <div className="hs-spot-media">
        <Image src={image} alt="" fill sizes="(max-width: 960px) 100vw, 50vw" style={{ objectFit: "cover" }} />
      </div>
      <div className="hs-spot-body">
        <h2 className="hs-title">{title}</h2>
        <p className="hs-text">{text}</p>
        <div className="hs-minis">
          {products.map((p) => (
            <MiniProduct key={p.id} p={p} />
          ))}
        </div>
        <Link href={href} className="hs-btn">
          {cta}
        </Link>
      </div>
    </section>
  );
}

/** Qui sommes-nous / notre démarche : ce que fait le site et comment, sans promesse invérifiable. */
export function HomeAbout() {
  return (
    <section className="hs-about">
      <div className="container hs-about-inner">
        <div className="hs-about-media">
          <Image src="/demo-photos/home-demarche-v2.jpg" alt={t("Rangers, sac à dos et veste dans le coffre avant une sortie en forêt")} fill sizes="(max-width: 960px) 100vw, 45vw" style={{ objectFit: "cover" }} />
        </div>
        <div>
          <h2 className="hs-title">{t("Qui sommes-nous")}</h2>
          <p className="hs-text">
            {t("WildTrail est une boutique française de surplus militaire, de chasse et d'outdoor. Nous sélectionnons un matériel solide et utile, nous expliquons clairement à quoi sert chaque article, et nous vous répondons depuis la France.")}
          </p>
          <ul className="hs-about-list">
            <li>{t("Livraison offerte")}</li>
            <li>{t("14 jours pour changer d'avis")}</li>
            <li>{t("Service client en France")}</li>
          </ul>
          <Link href="/notre-histoire" className="hs-btn">
            {t("En savoir plus")}
          </Link>
        </div>
      </div>
    </section>
  );
}

export function HomeGuides({ posts }) {
  if (!posts.length) return null;
  return (
    <section className="container hs-guides">
      <div className="hs-head hs-head--row">
        <div>
          <h2 className="hs-title">{t("Apprendre à bien s'équiper")}</h2>
        </div>
        <Link href="/blog" className="hs-link">
          {t("Tous nos guides →")}
        </Link>
      </div>
      <div className="hs-guides-grid">
        {posts.map((p) => (
          <BlogCard key={p.slug} post={p} />
        ))}
      </div>
    </section>
  );
}

// i18n-keys
export const HOME_FAQ = [
  {
    question: "Qu'est-ce que WildTrail ?",
    answer:
      "Une boutique en ligne française spécialisée dans le surplus militaire, l'équipement de chasse et l'outdoor : vêtements militaires, rangers, équipement tactique, survie, bivouac, camouflage et optique. Nous sélectionnons les articles et les proposons sous la marque WildTrail, avec des fiches détaillées et des guides d'achat.",
  },
  {
    question: "Combien coûte la livraison ?",
    answer:
      "La livraison est offerte, sans minimum d'achat. Chaque colis est expédié avec un numéro de suivi, et la date de livraison estimée est affichée sur chaque fiche produit avant de commander.",
  },
  {
    question: "Comment choisir ma taille ?",
    answer:
      "Chaque vêtement et chaque paire de chaussures a son guide des tailles, accessible à côté du choix de la taille sur la fiche produit. Entre deux tailles, prenez la plus grande. Si la taille ne convient pas, vous pouvez nous retourner l'article.",
  },
  {
    question: "Puis-je retourner un article ?",
    answer:
      "Oui, vous avez 14 jours après réception pour changer d'avis et nous retourner un article. Les conditions sont détaillées dans nos conditions générales de vente.",
  },
  {
    question: "Le paiement est-il sécurisé ?",
    answer: "Oui, le paiement par carte bancaire passe par une plateforme de paiement sécurisée. Nous n'avons jamais accès à vos coordonnées bancaires.",
  },
  {
    question: "Comment vous contacter ?",
    answer: "Par e-mail, depuis la page contact. Notre service client est basé en France et répond aux questions sur les produits, les tailles, les commandes et les retours.",
  },
];

export function HomeFaq() {
  return (
    <section className="container hs-faq">
      <div className="ps-faq">
        <div className="ps-faq-head">
          <h2 className="ps-title">{t("Avant de commander")}</h2>
          <p>{t("Livraison, tailles, retours, paiement : l'essentiel en quelques réponses. Une autre question ? Écrivez-nous.")}</p>
          <Link href="/contact" className="hs-btn">
            {t("Nous contacter")}
          </Link>
        </div>
        <div className="ps-faq-list">
          {HOME_FAQ.map((f, i) => (
            <details key={f.question} className="guide-faq-item" open={i === 0}>
              <summary>{t(f.question)}</summary>
              <p>{t(f.answer)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
