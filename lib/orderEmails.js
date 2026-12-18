// E-mails de commande, aux couleurs du site (mêmes réglages que les autres e-mails).
import { getSettings } from "./settings";
import { wrapEmailTemplate } from "./emailTemplate";

const FONT = "font-family:Arial,Helvetica,sans-serif;";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const euros = (value) => `${Number(value).toFixed(2).replace(".", ",")} €`;

// Les commandes anciennes n'ont qu'un nom complet.
const greetingName = (customer) => customer.firstName || String(customer.name || "").trim().split(/\s+/)[0];

export async function getEmailBrand() {
  const [theme, content, seo, legal] = await Promise.all([
    getSettings("themeV2"),
    getSettings("content"),
    getSettings("seo"),
    getSettings("legal"),
  ]);
  return {
    accent: theme.green900 || "#11171c",
    highlight: theme.accent || "#9bcb3c",
    logoUrl: content.logoImage?.url || "",
    siteTitle: seo.siteTitle || "WildTrail",
    siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || "https://www.wildtrail.fr").replace(/\/$/, ""),
    contactEmail: legal.email || "",
  };
}

const title = (brand, text) =>
  `<h2 style="font-size:22px;font-weight:800;color:${brand.accent};margin:0 0 12px;${FONT}">${text}</h2>`;
const paragraph = (html) => `<p style="font-size:15px;line-height:1.6;color:#333333;margin:0 0 16px;${FONT}">${html}</p>`;
const button = (brand, url, label) =>
  `<div style="text-align:center;margin:8px 0 20px;"><a href="${escapeHtml(url)}" style="display:inline-block;background:${brand.highlight};color:${brand.accent};text-decoration:none;font-weight:700;font-size:15px;padding:14px 30px;border-radius:8px;${FONT}">${label}</a></div>`;

function itemsTable(brand, order) {
  const row = (label, value, strong = false) =>
    `<tr><td colspan="2" style="padding:6px 0;font-size:${strong ? 16 : 14}px;font-weight:${strong ? 800 : 400};color:${strong ? brand.accent : "#555555"};${FONT}">${label}</td><td align="right" style="padding:6px 0;font-size:${strong ? 16 : 14}px;font-weight:${strong ? 800 : 400};color:${strong ? brand.accent : "#555555"};white-space:nowrap;${FONT}">${value}</td></tr>`;

  const lines = order.items
    .map(
      (it) => `<tr>
        <td width="68" style="padding:10px 0;border-bottom:1px solid #e6e2d8;">${it.image ? `<img src="${escapeHtml(it.image)}" alt="" width="56" height="56" style="display:block;border-radius:8px;object-fit:contain;background:#ffffff;" />` : ""}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e6e2d8;font-size:14px;color:#202822;${FONT}">${escapeHtml(it.name)}<br /><span style="color:#8a938c;font-size:13px;">Quantité : ${Number(it.qty)}${it.variant ? ` · ${escapeHtml(it.variant)}` : ""}</span></td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #e6e2d8;font-size:14px;color:#202822;white-space:nowrap;${FONT}">${euros(it.price * it.qty)}</td>
      </tr>`
    )
    .join("");

  return `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 20px;">
    ${lines}
    ${order.discount ? row(`Code ${escapeHtml(order.discount.code)}`, `-${euros(order.discount.amount)}`) : ""}
    ${row("Livraison", "Gratuite")}
    ${row("Total payé", euros(order.total), true)}
  </table>`;
}

function addressBlock(customer) {
  return `<div style="background:#f4f2ec;border-radius:8px;padding:14px 16px;margin:0 0 20px;font-size:14px;line-height:1.6;color:#333333;${FONT}">
    <strong>Adresse de livraison</strong><br />
    ${escapeHtml(customer.name)}<br />
    ${escapeHtml(customer.address)}<br />
    ${escapeHtml(customer.postalCode)} ${escapeHtml(customer.city)}<br />
    ${escapeHtml(customer.country)}
  </div>`;
}

export function wrapOrderEmail(brand, bodyHtml) {
  const contact = brand.contactEmail
    ? ` Une question ? Écrivez-nous à <a href="mailto:${escapeHtml(brand.contactEmail)}" style="color:#8a938c;">${escapeHtml(brand.contactEmail)}</a>.`
    : "";
  return wrapEmailTemplate({
    bodyHtml,
    siteTitle: brand.siteTitle,
    logoUrl: brand.logoUrl,
    accentColor: brand.accent,
    // Comme l'en-tête du site : fond blanc, liseré vert.
    headerStyle: `background:#ffffff;border-top:5px solid ${brand.highlight};border-bottom:1px solid #e2e4df;`,
    footerHtml: `Vous recevez cet e-mail suite à votre commande sur <a href="${escapeHtml(brand.siteUrl)}" style="color:#8a938c;">${escapeHtml(brand.siteTitle)}</a>.${contact}`,
  });
}

export function orderConfirmationEmail(brand, orderId, order) {
  const firstName = greetingName(order.customer);
  const body = `
    ${title(brand, "Merci pour votre commande !")}
    ${paragraph(`Bonjour ${escapeHtml(firstName)},<br />Votre paiement est bien reçu. Nous préparons votre commande et vous enverrons un e-mail avec votre numéro de suivi dès son expédition.`)}
    ${paragraph(`Commande n° <strong>${escapeHtml(orderId)}</strong>`)}
    ${itemsTable(brand, order)}
    ${addressBlock(order.customer)}
    ${button(brand, `${brand.siteUrl}/commande/confirmation/${orderId}`, "Voir ma commande")}
  `;
  return { subject: "Votre commande est confirmée", html: wrapOrderEmail(brand, body) };
}

/** E-mail d'une étape de livraison (voir lib/trackingStages.js). */
export function trackingEmail(brand, orderId, order, stage) {
  const firstName = greetingName(order.customer);
  const shipping = order.shipping || {};
  const { carrier } = shipping;
  const box = (inner) =>
    `<div style="background:#f4f2ec;border-radius:8px;padding:14px 16px;margin:0 0 14px;text-align:center;font-size:13px;color:#555555;${FONT}">${inner}</div>`;
  const number = (n) => `<strong style="font-size:18px;letter-spacing:1px;color:${brand.accent};">${escapeHtml(n)}</strong>`;
  let reference = "";
  let action = "";
  // Colis avec numéro WildTrail : le numéro du fournisseur n'est jamais montré au client.
  const parcels = (shipping.parcels || []).filter((p) => p.publicNumber);
  if (parcels.length) {
    const all = order.items || [];
    const multi = parcels.length > 1;
    reference = (multi ? paragraph(`Votre commande arrive en <strong>${parcels.length} colis</strong>, chacun avec son numéro de suivi :`) : "") +
      parcels
        .map((p, i) => {
          const url = `${brand.siteUrl}/suivi?numero=${encodeURIComponent(p.publicNumber)}`;
          const items = multi ? (p.items?.length ? p.items.map((k) => all[k]).filter(Boolean) : all) : [];
          const list = items.length
            ? `<br /><span style="font-size:13px;color:#555555;">${items.map((it) => `${Number(it.qty || it.quantity || 1)} × ${escapeHtml(it.name)}`).join("<br />")}</span>`
            : "";
          return box(
            `${multi ? `Colis ${i + 1}` : "Numéro de suivi"}${carrier ? ` · ${escapeHtml(carrier)}` : ""}<br />${number(p.publicNumber)}${list}<br /><a href="${url}" style="display:inline-block;margin-top:8px;color:${brand.accent};font-weight:700;">Suivre ce colis</a>`
          );
        })
        .join("");
    if (!multi) action = button(brand, `${brand.siteUrl}/suivi?numero=${encodeURIComponent(parcels[0].publicNumber)}`, "Suivre mon colis");
  } else {
    // Anciennes commandes : numéro et lien saisis tels quels.
    if (shipping.trackingNumber) reference = box(`Numéro de suivi${carrier ? ` · ${escapeHtml(carrier)}` : ""}<br />${number(shipping.trackingNumber)}`);
    action = shipping.trackingUrl
      ? button(brand, shipping.trackingUrl, "Suivre mon colis")
      : button(brand, `${brand.siteUrl}/commande/confirmation/${orderId}`, "Voir ma commande");
  }
  const body = `
    ${title(brand, stage.title)}
    ${paragraph(`Bonjour ${escapeHtml(firstName)},<br />${stage.text}`)}
    ${paragraph(`Commande n° <strong>${escapeHtml(orderId)}</strong>`)}
    ${reference}
    ${action}
  `;
  return { subject: stage.subject, html: wrapOrderEmail(brand, body) };
}

/** Avertit le vendeur d'un incident signalé par le transporteur. */
export function trackingProblemEmail(brand, orderId, order) {
  const body = `
    ${title(brand, "Incident de livraison à vérifier")}
    ${paragraph(`Le transporteur signale un problème (retour, perte, blocage...) pour la commande <strong>${escapeHtml(orderId)}</strong> de ${escapeHtml(order.customer?.name)}, colis ${escapeHtml(order.shipping?.trackingNumber)}. Le client n'a pas été prévenu.`)}
    ${button(brand, `${brand.siteUrl}/admin/orders/${orderId}`, "Ouvrir la commande")}
  `;
  return { subject: "Incident de livraison à vérifier", html: wrapOrderEmail(brand, body) };
}

/** Avertit le vendeur d'une nouvelle vente à commander chez le fournisseur. */
export function newOrderNotificationEmail(brand, orderId, order) {
  const body = `
    ${title(brand, "Nouvelle commande payée")}
    ${paragraph(`${escapeHtml(order.customer.name)} · ${escapeHtml(order.customer.email)} · ${escapeHtml(order.customer.phone)}`)}
    ${itemsTable(brand, order)}
    ${addressBlock(order.customer)}
    ${button(brand, `${brand.siteUrl}/admin/orders/${orderId}`, "Ouvrir la commande")}
  `;
  return { subject: `Nouvelle commande de ${euros(order.total)}`, html: wrapOrderEmail(brand, body) };
}
