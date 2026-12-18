"use client";

import { useState } from "react";
import Link from "@/components/LocaleLink";
import BrandLogo from "./BrandLogo";
import PaymentIcons from "./PaymentIcons";
import LanguageSwitcher from "./LanguageSwitcher";
import { useT, useLang } from "@/lib/i18n/client";
import { addSubscriber } from "@/lib/subscribers";
import { CONSENT_MODE, OPEN_CONSENT_EVENT } from "@/lib/gtag";

/**
 * Rouvre la bannière de consentement. Le RGPD impose que retirer son
 * consentement soit aussi simple que de le donner : ce lien est ce qui rend
 * la bannière réversible. Rien n'est rendu si le mode consentement est inactif,
 * pour ne pas afficher un lien qui n'ouvrirait rien.
 */
function CookiePreferencesLink() {
  const t = useT();
  if (!CONSENT_MODE) return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))}
      style={{
        background: "none",
        border: "none",
        padding: 0,
        font: "inherit",
        color: "inherit",
        cursor: "pointer",
        textAlign: "left",
      }}
    >
      {t("Préférences cookies")}
    </button>
  );
}

export default function Footer({ content }) {
  const t = useT();
  const lang = useLang();
  const [subscribed, setSubscribed] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubscribe(e) {
    e.preventDefault();
    setError("");
    const email = e.target.elements.email.value;
    setSubmitting(true);
    try {
      await addSubscriber(email, "footer");
      setSubscribed(true);
    } catch (err) {
      setError(err.message || t("Une erreur est survenue, veuillez réessayer."));
    } finally {
      setSubmitting(false);
    }
  }

  const shop = [
    [t("Vêtements militaires"), "/produits/vetements-militaires"],
    [t("Rangers et chaussures"), "/produits/chaussures-militaires"],
    [t("Équipement tactique"), "/produits/equipement-tactique"],
    [t("Survie"), "/produits/survie"],
    [t("Bivouac"), "/produits/bivouac"],
    [t("Camouflage et affût"), "/produits/camouflage-affut"],
    [t("Optique et caméras"), "/produits/optique-cameras"],
    [t("Tous les produits"), "/produits"],
  ];
  const guides = [
    [t("Bien choisir ses rangers"), "/blog/rangers-comment-choisir"],
    [t("Composer un kit de survie"), "/blog/kit-survie-contenu"],
    [t("Tous nos guides"), "/blog"],
  ];
  const help = [
    [t("Nous contacter"), "/contact"],
    [t("Suivre mon colis"), "/suivi"],
    [t("Livraison"), "/livraison"],
    [t("Retours et remboursements"), "/cgv"],
    [t("Qui sommes-nous"), "/notre-histoire"],
  ];
  const col = (title, links) => (
    <div className="ft-col">
      <h4>{title}</h4>
      <ul>
        {links.map(([label, href]) => (
          <li key={href}>
            <Link href={href}>{label}</Link>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <footer className="ft footer">
      <div className="ft-trust">
        <div className="container ft-trust-inner">
          <div><strong>{t("Livraison offerte")}</strong><span>{t("sans minimum d'achat, avec suivi")}</span></div>
          <div><strong>{t("14 jours")}</strong><span>{t("pour changer d'avis")}</span></div>
          <div><strong>{t("Paiement sécurisé")}</strong><span>{t("par carte bancaire")}</span></div>
          <div><strong>{t("SAV en France")}</strong><span>{t("réponse par e-mail")}</span></div>
        </div>
      </div>

      <div className="ft-news">
        <div className="container ft-news-inner">
          <div>
            <h3>{t("Conseils, nouveautés et bons plans")}</h3>
            <p>{t("Un e-mail de temps en temps : nos nouveaux guides, les arrivages et les offres. Désinscription en un clic.")}</p>
          </div>
          {subscribed ? (
            <p className="ft-news-thanks">{t("Merci, votre inscription est bien prise en compte.")}</p>
          ) : (
            <form onSubmit={handleSubscribe} className="ft-news-form">
              <input type="email" name="email" required placeholder={t("Votre adresse e-mail")} aria-label={t("E-mail")} />
              <button type="submit" disabled={submitting}>
                {submitting ? t("Envoi…") : t("Je m'inscris")}
              </button>
              {error ? <p className="ft-news-error">{error}</p> : null}
            </form>
          )}
        </div>
      </div>

      <div className="container ft-main">
        <div className="ft-brand">
          <Link href="/" className="logo footer-logo" aria-label={t("WildTrail, accueil")}>
            <BrandLogo light />
          </Link>
          <p>{content.footerDescription}</p>
          <Link href="/notre-histoire" className="ft-more">
            {t("Découvrir notre démarche →")}
          </Link>
        </div>
        {col(t("La boutique"), shop)}
        {/* Le blog n'existe qu'en français */}
        {col(t("Guides et conseils"), guides)}
        {col(t("Aide"), help)}
        <div className="ft-col">
          <h4>{t("Informations")}</h4>
          <ul>
            <li><Link href="/mentions-legales">{t("Mentions légales")}</Link></li>
            <li><Link href="/cgv">{t("Conditions générales de vente")}</Link></li>
            <li><Link href="/livraison">{t("Politique de livraison")}</Link></li>
            <li><CookiePreferencesLink /></li>
            <li><LanguageSwitcher className="footer-lang" /></li>
          </ul>
        </div>
      </div>

      <div className="ft-bottom">
        <div className="container ft-bottom-inner">
          <span>{t("© {year} WildTrail. Tous droits réservés.", { year: new Date().getFullYear() })}</span>
          <PaymentIcons methods={["cb", "visa", "mastercard"]} />
        </div>
      </div>
    </footer>
  );
}
