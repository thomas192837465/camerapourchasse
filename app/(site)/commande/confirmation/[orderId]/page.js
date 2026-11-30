import Link from "next/link";
import { getOrderById, ORDER_STATUSES } from "@/lib/orders";
import { CheckIcon } from "@/components/Icons";
import { formatPrice } from "@/lib/format";
import { stripe, stripeEnabled } from "@/lib/stripeServer";
import { finalizeOrder } from "@/lib/orderFinalize";
import PaymentDone from "@/components/PaymentDone";

export const metadata = {
  title: "Commande confirmée",
  robots: { index: false, follow: true },
};

function statusLabel(value) {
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
  if (intent.status === "processing") return "processing";
  if (intent.status !== "succeeded") return "failed";

  // Crée la commande si le webhook Stripe ne l'a pas déjà fait.
  try {
    await finalizeOrder(intent);
  } catch (err) {
    console.error("Finalisation de la commande :", err);
  }
  return "paid";
}

function Message({ title, children, link = "/produits", linkLabel = "Continuer mes achats" }) {
  return (
    <main className="container">
      <div className="confirmation-box">
        <h1 className="page-title">{title}</h1>
        <p style={{ color: "var(--ink-soft)", marginBottom: 24 }}>{children}</p>
        <Link href={link} className="btn btn-primary">
          {linkLabel}
        </Link>
      </div>
    </main>
  );
}

export default async function ConfirmationPage({ params, searchParams }) {
  const { orderId } = await params;
  const { payment_intent: intentId } = await searchParams;
  const payment = await checkPayment(intentId, orderId);

  if (payment === "failed") {
    return (
      <Message title="Le paiement n'a pas abouti" link="/commande" linkLabel="Réessayer le paiement">
        Aucun montant n&apos;a été prélevé. Votre panier est conservé.
      </Message>
    );
  }

  const order = await getOrderById(orderId).catch(() => null);

  if (!order) {
    if (payment === "paid" || payment === "processing") {
      return (
        <Message title="Paiement en cours de validation">
          Votre paiement a été transmis. Vous recevrez un e-mail de confirmation dès qu&apos;il sera validé — inutile
          de payer à nouveau. Référence : <strong>{orderId}</strong>
        </Message>
      );
    }
    return <Message title="Commande introuvable">Vérifiez le lien reçu par e-mail.</Message>;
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
        <h1 className="page-title">Merci, votre commande est confirmée !</h1>
        <p style={{ color: "var(--ink-soft)", marginBottom: 8 }}>
          Numéro de commande : <strong>{orderId}</strong>
        </p>
        <p style={{ color: "var(--ink-soft)", marginBottom: 24 }}>
          Statut : <strong>{statusLabel(order.status)}</strong> — un e-mail de confirmation vous est envoyé à{" "}
          {order.customer?.email}.
        </p>

        {order.items?.length ? (
          <div className="summary-card" style={{ textAlign: "left", marginBottom: 24 }}>
            {order.items.map((it, i) => (
              <div className="summary-row" key={i}>
                <span>
                  {it.name} × {it.qty}
                </span>
                <span>{formatPrice(it.qty * it.price)}</span>
              </div>
            ))}
            {order.discount ? (
              <div className="summary-row summary-discount">
                <span>Code {order.discount.code}</span>
                <span>-{formatPrice(order.discount.amount)}</span>
              </div>
            ) : null}
            <div className="summary-row total">
              <span>Total</span>
              <span>{formatPrice(order.total)}</span>
            </div>
            {order.shipping?.trackingNumber ? (
              <p style={{ marginTop: 14, fontSize: "0.85rem", color: "var(--ink-soft)" }}>
                Suivi : {order.shipping.trackingNumber}
                {order.shipping.trackingUrl ? (
                  <>
                    {" "}
                    —{" "}
                    <a href={order.shipping.trackingUrl} target="_blank" rel="noopener noreferrer">
                      suivre le colis
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
        ) : null}

        <Link href="/produits" className="btn btn-primary">
          Continuer mes achats
        </Link>
      </div>
    </main>
  );
}
