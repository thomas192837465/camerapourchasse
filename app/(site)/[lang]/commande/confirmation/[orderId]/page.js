import Link from "@/components/LocaleLink";
import { getOrderById, ORDER_STATUSES } from "@/lib/orders";
import { CheckIcon } from "@/components/Icons";
import { stripe, stripeEnabled } from "@/lib/stripeServer";
import { finalizeOrder } from "@/lib/orderFinalize";
import { orderFromIntent, withTimeout } from "@/lib/checkoutFallback";
import PaymentDone from "@/components/PaymentDone";
import { setLang, t, lp, price } from "@/lib/i18n/server";
import { rich } from "@/lib/i18n/rich";

export async function generateMetadata({ params }) {
  setLang((await params).lang);
  return {
    title: t("Commande confirmée"),
    robots: { index: false, follow: true },
  };
}

// Libellés des statuts (copie de ORDER_STATUSES de lib/orders.js, pour la traduction à l'affichage).
// i18n-keys
const STATUS_LABELS = {
  nouvelle: "Nouvelle",
  en_preparation: "En préparation",
  expediee: "Expédiée",
  livree: "Livrée",
  annulee: "Annulée",
};

function statusLabel(value) {
  if (STATUS_LABELS[value]) return t(STATUS_LABELS[value]);
  return ORDER_STATUSES.find((s) => s.value === value)?.label || value;
}

/** État du paiement au retour de Stripe, vérifié auprès de Stripe (jamais d'après l'adresse seule). */
async function checkPayment(intentId, orderId) {
  if (!intentId || !stripeEnabled()) return null;
  let intent;
  try {
    intent = await stripe().paymentIntents.retrieve(String(intentId));
  } catch (err) {
    console.error("Paiement introuvable :", err.message);
    return null;
  }
  if (intent.metadata?.orderId !== orderId) return null;
  if (intent.status === "processing") return { status: "processing", intent };
  if (intent.status !== "succeeded") return { status: "failed", intent };

  // Crée la commande si le webhook Stripe ne l'a pas déjà fait.
  try {
    await finalizeOrder(intent);
  } catch (err) {
    console.error("Finalisation de la commande :", err);
    return { status: "paid", intent, dbDown: true };
  }
  return { status: "paid", intent };
}

function Message({ title, children, link = "/produits", linkLabel }) {
  return (
    <main className="container">
      <div className="confirmation-box">
        <h1 className="page-title">{title}</h1>
        <p style={{ color: "var(--ink-soft)", marginBottom: 24 }}>{children}</p>
        <Link href={link} className="btn btn-primary">
          {linkLabel || t("Continuer mes achats")}
        </Link>
      </div>
    </main>
  );
}

export default async function ConfirmationPage({ params, searchParams }) {
  setLang((await params).lang);
  const { orderId } = await params;
  const { payment_intent: intentId } = await searchParams;
  const checked = await checkPayment(intentId, orderId);
  const payment = checked?.status || null;

  if (payment === "failed") {
    return (
      <Message title={t("Le paiement n'a pas abouti")} link="/commande" linkLabel={t("Réessayer le paiement")}>
        {t("Aucun montant n'a été prélevé. Votre panier est conservé.")}
      </Message>
    );
  }

  // Base saturée : la commande payée s'affiche depuis les données du paiement Stripe.
  const order =
    (checked?.dbDown ? null : await withTimeout(getOrderById(orderId), 8000).catch(() => null)) ||
    (payment === "paid" ? orderFromIntent(checked.intent) : null);

  if (!order) {
    if (payment === "paid" || payment === "processing") {
      return (
        <Message title={t("Paiement en cours de validation")}>
          {rich(
            t(
              "Votre paiement a été transmis. Vous recevrez un e-mail de confirmation dès qu'il sera validé — inutile de payer à nouveau. Référence : <0/>"
            ),
            [<strong key="o">{orderId}</strong>]
          )}
        </Message>
      );
    }
    return <Message title={t("Commande introuvable")}>{t("Vérifiez le lien reçu par e-mail.")}</Message>;
  }

  return (
    <main className="container">
      {payment === "paid" ? (
        <PaymentDone
          orderId={orderId}
          purchase={{
            value: order.total,
            items: (order.items || []).map((it) => ({
              productId: it.productId,
              shopifyVariantId: it.variantId,
              name: it.name,
              price: it.price,
              qty: it.qty,
            })),
            customer: order.customer,
          }}
        />
      ) : null}
      <div className="confirmation-box">
        <div className="confirmation-icon">
          <CheckIcon />
        </div>
        <h1 className="page-title">{t("Merci, votre commande est confirmée !")}</h1>
        <p style={{ color: "var(--ink-soft)", marginBottom: 8 }}>
          {rich(t("Numéro de commande : <0/>"), [<strong key="o">{orderId}</strong>])}
        </p>
        <p style={{ color: "var(--ink-soft)", marginBottom: 24 }}>
          {rich(t("Statut : <0/> — un e-mail de confirmation vous est envoyé à {email}.", { email: order.customer?.email || "" }), [
            <strong key="s">{statusLabel(order.status)}</strong>,
          ])}
        </p>

        {order.items?.length ? (
          <div className="summary-card" style={{ textAlign: "left", marginBottom: 24 }}>
            {order.items.map((it, i) => (
              <div className="summary-row" key={i}>
                <span>
                  {it.name} × {it.qty}
                </span>
                <span>{price(it.qty * it.price)}</span>
              </div>
            ))}
            {order.discount ? (
              <div className="summary-row summary-discount">
                <span>{t("Code {code}", { code: order.discount.code })}</span>
                <span>-{price(order.discount.amount)}</span>
              </div>
            ) : null}
            <div className="summary-row total">
              <span>{t("Total")}</span>
              <span>{price(order.total)}</span>
            </div>
            {order.shipping?.publicNumbers?.length || order.shipping?.publicNumber ? (
              (order.shipping.publicNumbers || [order.shipping.publicNumber]).map((n) => (
                <p key={n} style={{ marginTop: 14, fontSize: "0.85rem", color: "var(--ink-soft)" }}>
                  {t("Suivi : {number}", { number: n })} —{" "}
                  <Link href={`/suivi?numero=${n}`}>{t("suivre le colis")}</Link>
                </p>
              ))
            ) : order.shipping?.trackingNumber ? (
              <p style={{ marginTop: 14, fontSize: "0.85rem", color: "var(--ink-soft)" }}>
                {t("Suivi : {number}", { number: order.shipping.trackingNumber })}
                {order.shipping.trackingUrl ? (
                  <>
                    {" "}
                    —{" "}
                    <a href={order.shipping.trackingUrl} target="_blank" rel="noopener noreferrer">
                      {t("suivre le colis")}
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
        ) : null}

        <Link href="/produits" className="btn btn-primary">
          {t("Continuer mes achats")}
        </Link>
      </div>
    </main>
  );
}
