"use client";

import { useState } from "react";
import { addSubscriber } from "@/lib/subscribers";
import { useT } from "@/lib/i18n/client";

export default function BlogNewsletterBox({ title }) {
  const t = useT();
  const [subscribed, setSubscribed] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubscribe(e) {
    e.preventDefault();
    setError("");
    const email = e.target.elements.email.value;
    setSubmitting(true);
    try {
      await addSubscriber(email, "blog");
      setSubscribed(true);
    } catch (err) {
      setError(err.message || t("Une erreur est survenue, veuillez réessayer."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="blog-newsletter-box">
      <h3>{title}</h3>
      {subscribed ? (
        <p className="blog-newsletter-thanks">{t("Merci ! Vous êtes bien inscrit(e).")}</p>
      ) : (
        <form onSubmit={handleSubscribe}>
          <input type="email" name="email" required placeholder={t("Votre adresse email")} aria-label={t("E-mail")} />
          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? t("Envoi…") : t("S'inscrire")}
          </button>
          {error ? <p className="blog-newsletter-note" style={{ color: "var(--gold)" }}>{error}</p> : null}
          <p className="blog-newsletter-note">{t("Aucun spam, désinscription en 1 clic.")}</p>
        </form>
      )}
    </div>
  );
}
