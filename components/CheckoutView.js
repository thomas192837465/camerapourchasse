"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { useCart } from "@/lib/cart-context";
import { useAuth } from "@/lib/auth";
import { getVisitorId } from "@/lib/cartActivity";
import { saveCartRecovery } from "@/lib/cartRecovery";
import { getStoredDiscountCode, storeDiscountCode, clearDiscountCode } from "@/lib/discountCode";
import { formatPrice } from "@/lib/format";

const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
// Chargé une seule fois, et seulement sur la page de paiement.
const stripePromise = PUBLISHABLE_KEY ? loadStripe(PUBLISHABLE_KEY) : null;

const FORM_STORAGE_KEY = "wt_checkout_form";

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
  const [form, setForm] = useState(emptyForm);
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
      if (saved) setForm((f) => ({ ...f, ...saved }));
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
      .catch(() => !cancelled && setQuoteError("Impossible de calculer votre commande. Vérifiez votre connexion."));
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
          <h2>Votre panier est vide</h2>
          <Link href="/produits" className="btn btn-primary">
            Découvrir nos Produits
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

      const isFrance = form.country.trim().toLowerCase() === "france";
      // En cas de succès, Stripe redirige vers la page de confirmation : la suite ne s'exécute
      // que si le paiement a échoué.
      const { error: payError } = await stripe.confirmPayment({
        elements,
        clientSecret: data.clientSecret,
        confirmParams: {
          return_url: `${window.location.origin}/commande/confirmation/${data.orderId}`,
          payment_method_data: {
            billing_details: {
              name: fullName,
              email: form.email,
              phone: form.phone,
              ...(isFrance
                ? { address: { line1: form.address, city: form.city, postal_code: form.postalCode, country: "FR" } }
                : {}),
            },
          },
        },
      });
      if (payError) throw new Error(payError.message);
    } catch (err) {
      setError(err.message || "Une erreur est survenue, veuillez réessayer.");
      setPaying(false);
    }
  }

  return (
    <main className="container">
      <h1 className="page-title">Finaliser la commande</h1>

      <form className="checkout-layout" onSubmit={handleSubmit}>
        <div className="form-card">
          <h2>Coordonnées & livraison</h2>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="firstName">Prénom</label>
              <input id="firstName" required pattern=".*\S.*" title="Indiquez votre prénom" autoComplete="given-name" value={form.firstName} onChange={set("firstName")} />
            </div>
            <div className="form-field">
              <label htmlFor="lastName">Nom</label>
              <input id="lastName" required pattern=".*\S.*" title="Indiquez votre nom" autoComplete="family-name" value={form.lastName} onChange={set("lastName")} />
            </div>
            <div className="form-field">
              <label htmlFor="email">E-mail</label>
              <input id="email" type="email" required autoComplete="email" value={form.email} onChange={set("email")} onBlur={handleEmailBlur} />
            </div>
            <div className="form-field">
              <label htmlFor="phone">Téléphone</label>
              <input id="phone" type="tel" required autoComplete="tel" value={form.phone} onChange={set("phone")} />
            </div>
            <div className="form-field full">
              <label htmlFor="address">Adresse</label>
              <input id="address" required autoComplete="street-address" value={form.address} onChange={set("address")} />
            </div>
            <div className="form-field">
              <label htmlFor="city">Ville</label>
              <input id="city" required autoComplete="address-level2" value={form.city} onChange={set("city")} />
            </div>
            <div className="form-field">
              <label htmlFor="postalCode">Code postal</label>
              <input id="postalCode" required autoComplete="postal-code" value={form.postalCode} onChange={set("postalCode")} />
            </div>
            <div className="form-field full">
              <label htmlFor="country">Pays</label>
              <input id="country" required autoComplete="country-name" value={form.country} onChange={set("country")} />
            </div>
          </div>

          <h2 style={{ marginTop: 24 }}>Paiement</h2>
          {!stripePromise ? (
            <div className="banner warning">Le paiement en ligne n&apos;est pas encore configuré.</div>
          ) : quote ? (
            <Elements
              stripe={stripePromise}
              options={{
                mode: "payment",
                amount: quote.amountCents,
                currency: "eur",
                locale: "fr",
                appearance: accent ? { variables: { colorPrimary: accent } } : undefined,
              }}
            >
              <PaymentElement />
              <StripeBridge bridge={bridge} />
            </Elements>
          ) : quoteError ? null : (
            <p className="form-hint">Chargement du paiement sécurisé…</p>
          )}

          {error || quoteError ? (
            <div className="banner error" role="alert" style={{ marginTop: 14 }}>
              {error || quoteError}
            </div>
          ) : null}

          <button
            className="btn btn-accent btn-lg btn-block"
            type="submit"
            style={{ marginTop: 18 }}
            disabled={paying || !quote || !stripePromise}
          >
            {paying ? "Paiement en cours…" : quote ? `Payer ${formatPrice(quote.total)}` : "Payer"}
          </button>
          <p className="form-hint" style={{ marginTop: 10 }}>
            Paiement sécurisé par Stripe. En payant, vous acceptez nos <Link href="/cgv">conditions générales de vente</Link>.
          </p>
        </div>

        <div className="summary-card">
          <h2>Résumé</h2>
          {(quote?.items || items).map((it, i) => (
            <div className="summary-row" key={i}>
              <span>
                {it.name} × {it.qty}
                {it.variant ? <small style={{ display: "block", color: "var(--ink-soft)" }}>{it.variant}</small> : null}
              </span>
              <span>{formatPrice(it.qty * it.price)}</span>
            </div>
          ))}

          <div style={{ display: "flex", gap: 8, margin: "14px 0" }}>
            <input
              aria-label="Code de réduction"
              placeholder="Code de réduction"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                applyCode();
              }}
              style={{ flex: 1, minWidth: 0, padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 8 }}
            />
            <button type="button" className="btn btn-outline btn-sm" onClick={applyCode}>
              Appliquer
            </button>
          </div>
          {quote?.codeError ? <p className="form-hint" role="alert">{quote.codeError}</p> : null}

          {quote?.discount ? (
            <div className="summary-row summary-discount">
              <span>
                Code <strong>{quote.discount.code}</strong>
              </span>
              <span>-{formatPrice(quote.discount.amount)}</span>
            </div>
          ) : null}
          <div className="summary-row">
            <span>Livraison</span>
            <span>Gratuite</span>
          </div>
          <div className="summary-row total">
            <span>Total</span>
            <span>{formatPrice(quote ? quote.total : total)}</span>
          </div>
        </div>
      </form>
    </main>
  );
}
