import Link from "@/components/LocaleLink";
import { pageMetadata } from "@/lib/metadata";
import { setLang, t, lp } from "@/lib/i18n/server";
import { getPublicTracking, normalizePublicNumber } from "@/lib/publicTracking";

// Suivi de colis sans compte : le client saisit son numéro WildTrail (reçu par e-mail).
// Page calculée à chaque demande (le résultat est mis en cache 10 min dans lib/publicTracking.js).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params, searchParams }) {
  setLang((await params).lang);
  const meta = pageMetadata("/suivi", {
    title: t("Suivre mon colis"),
    description: t("Suivez votre colis WildTrail avec le numéro de suivi reçu par e-mail, sans créer de compte."),
  });
  // Une page de résultat (avec numéro) n'a rien à faire dans Google.
  if ((await searchParams)?.numero) meta.robots = { index: false, follow: false };
  return meta;
}

const STEPS = ["Commande expédiée", "En transit", "Arrivé dans le pays", "Livré"];

export default async function TrackingPage({ params, searchParams }) {
  const { lang } = await params;
  setLang(lang);
  const raw = String((await searchParams)?.numero || "").slice(0, 40);
  const number = normalizePublicNumber(raw);
  const result = raw ? await getPublicTracking(raw, lang).catch(() => ({ error: true })) : null;
  const step = result?.found ? (result.carrier?.step || (result.delivered ? 4 : 1)) : 0;

  return (
    <main className="container tracking-page">
      <nav className="breadcrumb">
        <Link href="/">{t("Accueil")}</Link>
        <span className="sep">/</span>
        <span className="current">{t("Suivre mon colis")}</span>
      </nav>

      <h1 className="listing-title">{t("Suivre mon colis")}</h1>
      <p className="tracking-intro">
        {t("Saisissez le numéro de suivi WildTrail reçu par e-mail à l'expédition de votre commande (il commence par WT).")}
      </p>

      <form className="tracking-form" action={lp("/suivi")} method="get" role="search">
        <label htmlFor="tracking-number" className="sr-only">
          {t("Numéro de suivi")}
        </label>
        <input
          id="tracking-number"
          name="numero"
          defaultValue={raw ? number : ""}
          placeholder="WT…"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
        />
        <button type="submit" className="btn btn-primary">
          {t("Suivre")}
        </button>
      </form>

      {result?.error ? (
        <p className="tracking-message">{t("Le suivi est momentanément indisponible. Réessayez dans quelques minutes.")}</p>
      ) : result && !result.found ? (
        <p className="tracking-message">
          {result.invalid
            ? t("Ce numéro n'a pas le bon format : il commence par WT, suivi de 10 lettres ou chiffres.")
            : t("Aucun colis ne correspond à ce numéro. Vérifiez-le dans l'e-mail d'expédition, ou contactez-nous.")}{" "}
          <Link href="/contact">{t("Nous contacter")}</Link>
        </p>
      ) : null}

      {result?.found ? (
        <section className="tracking-card" aria-live="polite">
          <div className="tracking-head">
            <div>
              <span className="tracking-label">
                {t("Numéro de suivi")}
                {result.parcel ? ` · ${t("colis {n} sur {total}", { n: result.parcel.index, total: result.parcel.count })}` : ""}
              </span>
              <strong className="tracking-number">{result.number}</strong>
            </div>
            <div className="tracking-status">
              {result.cancelled
                ? t("Commande annulée")
                : step === 4
                  ? t("Livré")
                  : result.carrier?.statusText || t(STEPS[Math.max(step, 1) - 1])}
            </div>
          </div>

          {!result.cancelled ? (
            <ol className="tracking-steps">
              {STEPS.map((label, i) => (
                <li key={label} className={i + 1 <= step ? "done" : ""} aria-current={i + 1 === step ? "step" : undefined}>
                  <span className="tracking-dot" aria-hidden="true" />
                  <span>{t(label)}</span>
                </li>
              ))}
            </ol>
          ) : null}

          {result.items?.length ? (
            <ul className="tracking-items">
              {result.items.map((it, i) => (
                <li key={i}>
                  {it.qty} × {it.name}
                  {it.variant ? <span> · {it.variant}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}

          <h2 className="tracking-subtitle">{t("Historique du colis")}</h2>
          {result.carrier?.events?.length ? (
            <ol className="tracking-events">
              {result.carrier.events.map((e, i) => (
                <li key={i}>
                  <time>{e.time}</time>
                  <span>{e.text}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="tracking-message">
              {result.carrierDown
                ? t("Le détail du transporteur est momentanément indisponible. Réessayez dans quelques minutes.")
                : t("Votre colis vient d'être expédié. Les premières informations de suivi peuvent mettre quelques jours à apparaître.")}
            </p>
          )}
          <p className="tracking-note">{t("Informations mises à jour toutes les 10 minutes environ.")}</p>
        </section>
      ) : null}
    </main>
  );
}
