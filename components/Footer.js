"use client";

import { useState } from "react";
import Link from "next/link";
import BrandLogo from "./BrandLogo";
import PaymentIcons from "./PaymentIcons";
import { addSubscriber } from "@/lib/subscribers";
import { CONSENT_MODE, OPEN_CONSENT_EVENT } from "@/lib/gtag";

/**
 * Rouvre la bannière de consentement. Le RGPD impose que retirer son
 * consentement soit aussi simple que de le donner : ce lien est ce qui rend
 * la bannière réversible. Rien n'est rendu si le mode consentement est inactif,
 * pour ne pas afficher un lien qui n'ouvrirait rien.
 */
function CookiePreferencesLink() {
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
      Préférences cookies
    </button>
  );
}

export default function Footer({ content }) {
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
      setError(err.message || "Une erreur est survenue, veuillez réessayer.");
    } finally {
      setSubmitting(false);
    }
  }

  const shop = [
    ["Vêtements militaires", "/produits/vetements-militaires"],
    ["Rangers et chaussures", "/produits/chaussures-militaires"],
    ["Équipement tactique", "/produits/equipement-tactique"],
    ["Survie", "/produits/survie"],
    ["Bivouac", "/produits/bivouac"],
    ["Camouflage et affût", "/produits/camouflage-affut"],
    ["Optique et caméras", "/produits/optique-cameras"],
    ["Tous les produits", "/produits"],
  ];
  const guides = [
    ["Bien choisir ses rangers", "/blog/rangers-comment-choisir"],
    ["Composer un kit de survie", "/blog/kit-survie-contenu"],
    ["Tous nos guides", "/blog"],
  ];
  const help = [
    ["Nous contacter", "/contact"],
    ["Livraison", "/livraison"],
    ["Retours et remboursements", "/cgv"],
    ["Qui sommes-nous", "/notre-histoire"],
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
    <footer className="ft">
      <div className="ft-trust">
        <div className="container ft-trust-inner">
          <div><strong>Livraison offerte</strong><span>sans minimum d&apos;achat, avec suivi</span></div>
          <div><strong>14 jours</strong><span>pour changer d&apos;avis</span></div>
          <div><strong>Paiement sécurisé</strong><span>par carte bancaire</span></div>
          <div><strong>SAV en France</strong><span>réponse par e-mail</span></div>
        </div>
      </div>

      <div className="ft-news">
        <div className="container ft-news-inner">
          <div>
            <h3>Conseils, nouveautés et bons plans</h3>
            <p>Un e-mail de temps en temps : nos nouveaux guides, les arrivages et les offres. Désinscription en un clic.</p>
          </div>
          {subscribed ? (
            <p className="ft-news-thanks">Merci, votre inscription est bien prise en compte.</p>
          ) : (
            <form onSubmit={handleSubscribe} className="ft-news-form">
              <input type="email" name="email" required placeholder="Votre adresse e-mail" aria-label="E-mail" />
              <button type="submit" disabled={submitting}>
                {submitting ? "Envoi…" : "Je m'inscris"}
              </button>
              {error ? <p className="ft-news-error">{error}</p> : null}
            </form>
          )}
        </div>
      </div>

      <div className="container ft-main">
        <div className="ft-brand">
          <Link href="/" className="logo footer-logo" aria-label="WildTrail, accueil">
            <BrandLogo light />
          </Link>
          <p>{content.footerDescription}</p>
          <Link href="/notre-histoire" className="ft-more">
            Découvrir notre démarche →
          </Link>
        </div>
        {col("La boutique", shop)}
        {col("Guides et conseils", guides)}
        {col("Aide", help)}
        <div className="ft-col">
          <h4>Informations</h4>
          <ul>
            <li><Link href="/mentions-legales">Mentions légales</Link></li>
            <li><Link href="/cgv">Conditions générales de vente</Link></li>
            <li><Link href="/livraison">Politique de livraison</Link></li>
            <li><CookiePreferencesLink /></li>
          </ul>
        </div>
      </div>

      <div className="ft-bottom">
        <div className="container ft-bottom-inner">
          <span>© {new Date().getFullYear()} WildTrail. Tous droits réservés.</span>
          <PaymentIcons methods={["cb", "visa", "mastercard"]} />
        </div>
      </div>
    </footer>
  );
}
