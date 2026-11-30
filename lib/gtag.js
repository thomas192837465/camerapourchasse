/**
 * Tag Google (Google Ads + GA4) — configuration et helpers d'événements.
 *
 * Les identifiants viennent de l'environnement pour ne jamais être commités :
 *   NEXT_PUBLIC_GOOGLE_ADS_ID   ex. "AW-1234567890"
 *   NEXT_PUBLIC_GA4_ID          ex. "G-ABCD123456"   (facultatif)
 *   NEXT_PUBLIC_CONSENT_MODE    "1" pour activer le mode consentement v2 (RGPD)
 *
 * Tant qu'aucun identifiant n'est défini, le tag ne se charge pas du tout :
 * le site fonctionne exactement comme avant.
 */

export const GOOGLE_ADS_ID = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID || "";
export const GA4_ID = process.env.NEXT_PUBLIC_GA4_ID || "";
export const CONSENT_MODE = process.env.NEXT_PUBLIC_CONSENT_MODE === "1";

export const googleTagEnabled = Boolean(GOOGLE_ADS_ID || GA4_ID);

function hasGtag() {
  return typeof window !== "undefined" && typeof window.gtag === "function";
}

/** Envoie un événement gtag. No-op silencieux si le tag n'est pas chargé. */
export function gtagEvent(name, params = {}) {
  if (!hasGtag()) return;
  window.gtag("event", name, params);
}

/** Met en forme les articles du panier au format `items` de gtag. */
export function toGtagItems(items = []) {
  return items.map((it) => ({
    item_id: it.shopifyVariantId || it.productId,
    item_name: it.name,
    item_variant: it.variant || undefined,
    price: Number(it.price) || 0,
    quantity: it.qty || 1,
  }));
}

/** Vue d'une fiche produit. */
export function trackViewItem({ id, name, price, currency = "EUR" }) {
  gtagEvent("view_item", {
    currency,
    value: Number(price) || 0,
    items: [{ item_id: id, item_name: name, price: Number(price) || 0, quantity: 1 }],
  });
}

/** Ajout au panier. */
export function trackAddToCart({ items, value, currency = "EUR" }) {
  gtagEvent("add_to_cart", { currency, value: Number(value) || 0, items: toGtagItems(items) });
}

/** Départ vers le paiement. */
export function trackBeginCheckout({ items, value, currency = "EUR" }) {
  gtagEvent("begin_checkout", { currency, value: Number(value) || 0, items: toGtagItems(items) });
}

// Action de conversion « Achat » du compte Google Ads WildTrail.
const PURCHASE_LABEL = "gzdvCLvmtYAdEJqoquJE";

/** Vente payée (remplace l'ancien pixel installé dans Shopify). */
export function trackPurchase({ orderId, value, items, customer }, attempt = 0) {
  if (!googleTagEnabled) return;
  // La page de confirmation peut s'afficher avant que le tag Google soit chargé.
  if (!hasGtag()) {
    if (attempt < 20) setTimeout(() => trackPurchase({ orderId, value, items, customer }, attempt + 1), 250);
    return;
  }
  // Conversions améliorées : seulement avec le consentement publicitaire. Google hache ces données.
  if (customer && adConsentGranted()) {
    window.gtag("set", "user_data", { email: customer.email, phone_number: customer.phone });
  }
  const params = { currency: "EUR", value: Number(value) || 0, transaction_id: orderId };
  if (GOOGLE_ADS_ID) gtagEvent("conversion", { ...params, send_to: `${GOOGLE_ADS_ID}/${PURCHASE_LABEL}` });
  if (GA4_ID) gtagEvent("purchase", { ...params, items: toGtagItems(items), send_to: GA4_ID });
}

/* -------------------------------------------------------------------------- */
/* Consentement (RGPD / mode consentement v2)                                  */
/* -------------------------------------------------------------------------- */

/**
 * Clé de stockage du choix du visiteur. Versionnée : si la liste des finalités
 * change un jour, incrémenter le suffixe redemande le consentement à tout le monde,
 * ce qu'exige la CNIL en cas d'évolution des traitements.
 */
export const CONSENT_STORAGE_KEY = "wt_consent_v1";

/** Événement global permettant de rouvrir la bannière (lien de pied de page). */
export const OPEN_CONSENT_EVENT = "wt:open-consent";

/** Émis dès que le visiteur a tranché : libère les autres surcouches du site. */
export const CONSENT_DECIDED_EVENT = "wt:consent-decided";

/**
 * Lit le choix enregistré.
 * `null` signifie « aucun choix exprimé » — la bannière doit alors s'afficher.
 * Ne jamais confondre avec un refus : un refus est un choix, et il est stocké.
 */
export function readStoredConsent() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return { ads: parsed.ads === true, analytics: parsed.analytics === true };
  } catch {
    // Stockage indisponible (navigation privée, cookies bloqués) : on redemande.
    return null;
  }
}

/** Transmet le choix à Google sans le stocker. */
export function applyConsent({ ads = false, analytics = false } = {}) {
  if (!hasGtag()) return;
  const adValue = ads ? "granted" : "denied";
  window.gtag("consent", "update", {
    ad_storage: adValue,
    ad_user_data: adValue,
    ad_personalization: adValue,
    analytics_storage: analytics ? "granted" : "denied",
  });
}

/**
 * Enregistre le choix du visiteur et l'applique immédiatement.
 * Le refus est stocké au même titre que l'acceptation : sans ça, la bannière
 * réapparaîtrait à chaque page, ce qui revient à harceler l'utilisateur jusqu'au oui.
 */
export function saveConsent({ ads = false, analytics = false } = {}) {
  const value = { ads: ads === true, analytics: analytics === true, ts: Date.now() };
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Choix non mémorisable : il reste valable pour la session en cours.
  }
  applyConsent(value);
  try {
    window.dispatchEvent(new Event(CONSENT_DECIDED_EVENT));
  } catch {}
  return value;
}

/** Le visiteur s'est-il déjà prononcé ? Sert à ne pas empiler deux surcouches. */
export function consentDecided() {
  if (!CONSENT_MODE) return true;
  return readStoredConsent() !== null;
}

/** Le visiteur a-t-il autorisé la mesure publicitaire ? */
export function adConsentGranted() {
  if (!CONSENT_MODE) return true; // Mode consentement désactivé : comportement inchangé.
  const stored = readStoredConsent();
  return Boolean(stored && stored.ads);
}

/** Accepte tout (bouton « Tout accepter »). */
export function grantAdConsent() {
  return saveConsent({ ads: true, analytics: true });
}

/** Refuse tout (bouton « Tout refuser »). */
export function denyAdConsent() {
  return saveConsent({ ads: false, analytics: false });
}
