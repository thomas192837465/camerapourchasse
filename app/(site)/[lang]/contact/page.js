import Link from "@/components/LocaleLink";
import { getSettings } from "@/lib/i18n/data";
import { pageMetadata } from "@/lib/metadata";
import ContactForm from "@/components/ContactForm";
import { setLang, t, lp } from "@/lib/i18n/server";

export const revalidate = 60;

export async function generateMetadata({ params }) {
  setLang((await params).lang);
  return pageMetadata("/contact", {
    title: t("Contact et SAV"),
    description:
      t("Une question sur un produit, une taille, une commande ou un retour ? Écrivez au service client WildTrail, basé en France."),
  });
}

export default async function ContactPage({ params }) {
  setLang((await params).lang);
  const [content, legal] = await Promise.all([getSettings("content"), getSettings("legal")]);
  const subjects = (content.contactSubjects || []).map((s) => String(s).trim()).filter(Boolean);
  const phoneHref = legal.phone ? `tel:${legal.phone.replace(/[^\d+]/g, "")}` : "";

  return (
    <main className="container contact-page">
      <nav className="breadcrumb">
        <Link href="/">{t("Accueil")}</Link>
        <span className="sep">/</span>
        <span className="current">{t("Contact")}</span>
      </nav>

      <h1 className="listing-title">{content.contactTitle || t("Contact")}</h1>
      {content.contactIntro ? <p className="contact-intro">{content.contactIntro}</p> : null}

      <div className="contact-grid">
        <section className="contact-card">
          <ContactForm subjects={subjects} successText={content.contactSuccess} fallbackEmail={legal.email} />
        </section>

        <aside className="contact-aside">
          {legal.email || legal.phone ? (
            <div className="contact-info">
              <h2>{t("Nous joindre")}</h2>
              {legal.email ? (
                <p>
                  <span>{t("E-mail")}</span>
                  <a href={`mailto:${legal.email}`}>{legal.email}</a>
                </p>
              ) : null}
              {legal.phone ? (
                <p>
                  <span>{t("Téléphone")}</span>
                  <a href={phoneHref}>{legal.phone}</a>
                </p>
              ) : null}
              {content.contactHours ? <p className="contact-hours">{content.contactHours}</p> : null}
            </div>
          ) : content.contactHours ? (
            <div className="contact-info">
              <p className="contact-hours">{content.contactHours}</p>
            </div>
          ) : null}

          <div className="contact-info">
            <h2>{t("Avant d'écrire")}</h2>
            <ul className="contact-links">
              <li>
                <Link href="/livraison">{t("Délais et suivi de livraison")}</Link>
              </li>
              <li>
                <Link href="/cgv">{t("Retours et garantie (CGV)")}</Link>
              </li>
              <li>
                <Link href="/produits">{t("Voir tout le catalogue")}</Link>
              </li>
              <li>
                <Link href="/blog">{t("Nos guides sur le blog")}</Link>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}
