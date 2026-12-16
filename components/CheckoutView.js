"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/LocaleLink";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { useCart, translateVariant } from "@/lib/cart-context";
import { useAuth } from "@/lib/auth";
import { getVisitorId } from "@/lib/cartActivity";
import { saveCartRecovery } from "@/lib/cartRecovery";
import { getStoredDiscountCode, storeDiscountCode, clearDiscountCode } from "@/lib/discountCode";
import { useT, useLang, useLocalePath, usePrice } from "@/lib/i18n/client";
import { LANG_INFO } from "@/lib/i18n/config";
import { rich } from "@/lib/i18n/rich";

const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
// Chargé une seule fois, et seulement sur la page de paiement.
const stripePromise = PUBLISHABLE_KEY ? loadStripe(PUBLISHABLE_KEY) : null;

const FORM_STORAGE_KEY = "wt_checkout_form";

// Pays de livraison : le nom français part dans la commande (lisible pour l'expédition),
// le code ISO part chez Stripe. Libellés traduits à l'affichage avec t(c.name).
// i18n-keys
const SHIPPING_COUNTRIES = [
  { code: "FR", name: "France" },
  { code: "BE", name: "Belgique" },
  { code: "LU", name: "Luxembourg" },
  { code: "DE", name: "Allemagne" },
  { code: "AT", name: "Autriche" },
  { code: "ES", name: "Espagne" },
  { code: "IT", name: "Italie" },
  { code: "PT", name: "Portugal" },
  { code: "DK", name: "Danemark" },
  { code: "IE", name: "Irlande" },
  { code: "NL", name: "Pays-Bas" },
  { code: "MC", name: "Monaco" },
];
const DEFAULT_COUNTRY_BY_LANG = { fr: "FR", de: "DE", es: "ES", it: "IT", pt: "PT", da: "DK", en: "IE" };

function countryByName(name) {
  const n = String(name || "").trim().toLowerCase();
  return SHIPPING_COUNTRIES.find((c) => c.name.toLowerCase() === n) || null;
}
function defaultCountryName(lang) {
  const code = DEFAULT_COUNTRY_BY_LANG[lang] || "FR";
  return SHIPPING_COUNTRIES.find((c) => c.code === code).name;
}

const emptyForm = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  postalCode: "",
  country: "France",
};

/** Donne au formulaire parent l'accès à Stripe (les hooks ne marchent que sous <Elements>). */
function StripeBridge({ bridge }) {
  const stripe = useStripe();
  const elements = useElements();
  useEffect(() => {
    bridge.current = { stripe, elements };
  }, [bridge, stripe, elements]);
  return null;
}

export default function CheckoutView() {
  const { items, total, hydrated } = useCart();
  const { user } = useAuth();
  const t = useT();
  const lang = useLang();
  const lp = useLocalePath();
  const price = usePrice();
  const [form, setForm] = useState(() => ({ ...emptyForm, country: defaultCountryName(lang) }));
  const [formLoaded, setFormLoaded] = useState(false);
  const [code, setCode] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState("");
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);
  const [accent, setAccent] = useState("");
  const bridge = useRef({});

  const lines = useMemo(
    () =>
      items.map((it) => ({
        productId: it.productId,
        variantId: it.shopifyVariantId || null,
        qty: it.qty,
        tiered: Boolean(it.tiers?.length && typeof it.fullPrice === "number"),
      })),
    [items]
  );
  const linesKey = JSON.stringify(lines);

  useEffect(() => {
    // Coordonnées gardées si le paiement échoue après une redirection (PayPal, 3-D Secure).
    try {
      const saved = JSON.parse(sessionStorage.getItem(FORM_STORAGE_KEY) || "null");
      if (saved) {
        // Ancien brouillon (pays saisi en texte libre) : on revient au pays par défaut s'il n'est pas dans la liste.
        if (!countryByName(saved.country)) delete saved.country;
        setForm((f) => ({ ...f, ...saved }));
      }
    } catch {}
    setFormLoaded(true);
    const stored = getStoredDiscountCode();
    setCode(stored);
    setCodeInput(stored);
    setAccent(getComputedStyle(document.documentElement).getPropertyValue("--green-900").trim());
  }, []);

  useEffect(() => {
    if (!formLoaded) return;
    try {
      sessionStorage.setItem(FORM_STORAGE_KEY, JSON.stringify(form));
    } catch {}
  }, [form, formLoaded]);

  useEffect(() => {
    if (!user) return;
    const [first = "", ...rest] = (user.displayName || "").trim().split(/\s+/);
    setForm((f) => ({
      ...f,
      firstName: f.firstName || first,
      lastName: f.lastName || rest.join(" "),
      email: f.email || user.email || "",
    }));
  }, [user]);

  // Le montant affiché (et prélevé) est toujours calculé par le serveur.
  useEffect(() => {
    if (!hydrated || !lines.length) return;
    let cancelled = false;
    fetch("/api/checkout/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines, code }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        setQuote(res.ok ? data.quote : null);
        setQuoteError(res.ok ? "" : data.error);
      })
      .catch(() => !cancelled && setQuoteError(t("Impossible de calculer votre commande. Vérifiez votre connexion.")));
    return () => {
      cancelled = true;
    };
    // linesKey résume lines.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, linesKey, code]);

  if (!hydrated) return <main className="container" />;

  if (!items.length) {
    return (
      <main className="container">
        <div className="empty-state">
          <h2>{t("Votre panier est vide")}</h2>
          <Link href="/produits" className="btn btn-primary">
            {t("Découvrir nos Produits")}
          </Link>
        </div>
      </main>
    );
  }

  function set(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  // Enregistre le brouillon de panier dès que l'e-mail est valide — permet une relance si le
  // client quitte la page sans finaliser (voir lib/cartRecovery.js).
  function handleEmailBlur() {
    if (!form.email.includes("@")) return;
    saveCartRecovery(getVisitorId(), { email: form.email, items, total });
  }

  function applyCode() {
    const next = codeInput.trim().toUpperCase();
    setCode(next);
    if (next) storeDiscountCode(next);
    else clearDiscountCode();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const { stripe, elements } = bridge.current;
    if (!stripe || !elements || !quote || paying) return;
    setError("");
    setPaying(true);
    const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`;

    try {
      const { error: fieldError } = await elements.submit();
      if (fieldError) return setPaying(false); // Stripe affiche déjà le message sous le champ.

      const res = await fetch("/api/checkout/intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines,
          code: quote.discount?.code || "",
          customer: form,
          expectedAmount: quote.amountCents,
          visitorId: getVisitorId(),
          idToken: user ? await user.getIdToken() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.quote) setQuote(data.quote);
        if (data.codeUsed) {
          setCode("");
          setCodeInput("");
          clearDiscountCode();
        }
        throw new Error(data.error);
      }

      // Pays choisi dans la liste : son code ISO accompagne l'adresse envoyée à Stripe.
      const countryCode = countryByName(form.country)?.code || "";
      // En cas de succès, Stripe redirige vers la page de confirmation : la suite ne s'exécute
      // que si le paiement a échoué.
      const { error: payError } = await stripe.confirmPayment({
        elements,
        clientSecret: data.clientSecret,
        confirmParams: {
          return_url: `${window.location.origin}${lp(`/commande/confirmation/${data.orderId}`)}`,
          payment_method_data: {
            billing_details: {
              name: fullName,
              email: form.email,
              phone: form.phone,
              ...(countryCode
                ? { address: { line1: form.address, city: form.city, postal_code: form.postalCode, country: countryCode } }
                : {}),
            },
          },
        },
      });
      if (payError) throw new Error(payError.message);
    } catch (err) {
      setError(err.message || t("Une erreur est survenue, veuillez réessayer."));
      setPaying(false);
    }
  }

  const shown = quote?.items || items;
  const subtotal = shown.reduce((sum, it) => sum + it.qty * it.price, 0);
  const grandTotal = quote ? quote.total : total;

  return (
    <main className="container co">
      <div className="co-head">
        <h1 className="co-title">{t("Paiement sécurisé")}</h1>
        <ol className="co-steps" aria-label={t("Étapes de la commande")}>
          <li className="done">
            <Link href="/panier">{t("Panier")}</Link>
          </li>
          <li className="current" aria-current="step">{t("Livraison et paiement")}</li>
          <li>{t("Confirmation")}</li>
        </ol>
      </div>

      <form className="co-layout" onSubmit={handleSubmit}>
        <div className="co-main">
          <section className="co-card">
            <h2 className="co-h2">
              <span className="co-num">1</span> {t("Vos coordonnées")}
            </h2>
            <div className="co-grid">
              <div className="co-field">
                <label htmlFor="firstName">{t("Prénom")}</label>
                <input id="firstName" required pattern=".*\S.*" title={t("Indiquez votre prénom")} autoComplete="given-name" value={form.firstName} onChange={set("firstName")} />
              </div>
              <div className="co-field">
                <label htmlFor="lastName">{t("Nom")}</label>
                <input id="lastName" required pattern=".*\S.*" title={t("Indiquez votre nom")} autoComplete="family-name" value={form.lastName} onChange={set("lastName")} />
              </div>
              <div className="co-field">
                <label htmlFor="email">{t("E-mail")}</label>
                <input id="email" type="email" required autoComplete="email" value={form.email} onChange={set("email")} onBlur={handleEmailBlur} />
                <small>{t("Pour la confirmation et le suivi du colis.")}</small>
              </div>
              <div className="co-field">
                <label htmlFor="phone">{t("Téléphone")}</label>
                <input id="phone" type="tel" required autoComplete="tel" value={form.phone} onChange={set("phone")} />
                <small>{t("Utile au transporteur en cas de besoin.")}</small>
              </div>
            </div>
          </section>

          <section className="co-card">
            <h2 className="co-h2">
              <span className="co-num">2</span> {t("Adresse de livraison")}
            </h2>
            <div className="co-grid">
              <div className="co-field full">
                <label htmlFor="address">{t("Adresse")}</label>
                <input id="address" required autoComplete="street-address" placeholder={t("Numéro et nom de rue")} value={form.address} onChange={set("address")} />
              </div>
              <div className="co-field">
                <label htmlFor="postalCode">{t("Code postal")}</label>
                <input id="postalCode" required autoComplete="postal-code" value={form.postalCode} onChange={set("postalCode")} />
              </div>
              <div className="co-field">
                <label htmlFor="city">{t("Ville")}</label>
                <input id="city" required autoComplete="address-level2" value={form.city} onChange={set("city")} />
              </div>
              <div className="co-field full">
                <label htmlFor="country">{t("Pays")}</label>
                <select id="country" required autoComplete="country" value={form.country} onChange={set("country")}>
                  {SHIPPING_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.name}>
                      {t(c.name)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="co-ship">
              <TruckIcon /> {t("Livraison offerte, avec numéro de suivi envoyé par e-mail.")}
            </p>
          </section>

          <section className="co-card">
            <h2 className="co-h2">
              <span className="co-num">3</span> {t("Paiement")}
              <span className="co-secure">
                <LockIcon /> {t("Chiffré et sécurisé")}
              </span>
            </h2>
            {!stripePromise ? (
              <div className="banner warning">{t("Le paiement en ligne n'est pas encore configuré.")}</div>
            ) : quote ? (
              <Elements
                stripe={stripePromise}
                options={{
                  mode: "payment",
                  amount: quote.amountCents,
                  currency: "eur",
                  locale: LANG_INFO[lang]?.stripe || "fr",
                  appearance: {
                    theme: "stripe",
                    variables: {
                      colorPrimary: "#3d4a22",
                      colorText: "#1d1f14",
                      colorBackground: "#ffffff",
                      borderRadius: "10px",
                      fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif",
                    },
                  },
                }}
              >
                <PaymentElement />
                <StripeBridge bridge={bridge} />
              </Elements>
            ) : quoteError ? null : (
              <p className="co-hint">{t("Chargement du paiement sécurisé…")}</p>
            )}

            {error || quoteError ? (
              <div className="banner error" role="alert" style={{ marginTop: 14 }}>
                {error || quoteError}
              </div>
            ) : null}

            <button className="co-pay" type="submit" disabled={paying || !quote || !stripePromise}>
              <LockIcon />
              {paying ? t("Paiement en cours…") : t("Payer {amount}", { amount: price(grandTotal) })}
            </button>
            <p className="co-hint co-legal">
              {t("Paiement traité par Stripe : vos données bancaires ne transitent pas par notre site.")}{" "}
              {rich(t("En payant, vous acceptez nos <0>conditions générales de vente</0>."), [
                (c) => (
                  <Link key="cgv" href="/cgv">
                    {c}
                  </Link>
                ),
              ])}
            </p>
          </section>
        </div>

        <aside className="co-summary">
          <h2 className="co-h2">{t("Votre commande")}</h2>
          <ul className="co-items">
            {shown.map((it, i) => {
              const image = it.image || items[i]?.image;
              return (
                <li key={i}>
                  <span className="co-thumb">
                    {image ? <img src={image} alt="" /> : null}
                    <span className="co-qty">{it.qty}</span>
                  </span>
                  <span className="co-item-name">
                    {it.name}
                    {it.variant ? <small>{translateVariant(it.variant, t)}</small> : null}
                  </span>
                  <span className="co-item-price">{price(it.qty * it.price)}</span>
                </li>
              );
            })}
          </ul>

          <div className="co-code">
            <input
              aria-label={t("Code de réduction")}
              placeholder={t("Code de réduction")}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                applyCode();
              }}
            />
            <button type="button" onClick={applyCode}>
              {t("Appliquer")}
            </button>
          </div>
          {quote?.codeError ? <p className="co-hint" role="alert">{quote.codeError}</p> : null}

          <dl className="co-totals">
            <div>
              <dt>{t("Sous-total")}</dt>
              <dd>{price(subtotal)}</dd>
            </div>
            {quote?.discount ? (
              <div className="co-discount">
                <dt>{rich(t("Code <0/>"), [<strong key="c">{quote.discount.code}</strong>])}</dt>
                <dd>-{price(quote.discount.amount)}</dd>
              </div>
            ) : null}
            <div>
              <dt>{t("Livraison")}</dt>
              <dd className="co-free">{t("Offerte")}</dd>
            </div>
            <div className="co-total">
              <dt>{t("Total TTC")}</dt>
              <dd>{price(grandTotal)}</dd>
            </div>
          </dl>

          <ul className="co-reassure">
            <li>
              <LockIcon /> {t("Paiement sécurisé par carte bancaire")}
            </li>
            <li>
              <ReturnIcon /> {t("Retours sous 14 jours")}
            </li>
            <li>
              <ChatIcon /> {t("SAV basé en France, réponse par e-mail")}
            </li>
          </ul>
        </aside>
      </form>
    </main>
  );
}

const iconProps = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
function LockIcon() {
  return (
    <svg {...iconProps}>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
function TruckIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" />
      <circle cx="7" cy="18" r="2" />
      <circle cx="17" cy="18" r="2" />
    </svg>
  );
}
function ReturnIcon() {
  return (
    <svg {...iconProps}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </svg>
  );
}
function ChatIcon() {
  return (
    <svg {...iconProps}>
      <path d="M21 12a8 8 0 0 1-11.8 7L4 20l1-4.6A8 8 0 1 1 21 12Z" />
    </svg>
  );
}
