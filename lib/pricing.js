// Calcul du montant à payer, côté serveur. Le navigateur envoie seulement quels articles et combien :
// les prix viennent toujours du catalogue, les remises des réglages du site.
import { catalogEntriesFrom } from "./catalog";
import { mergeShopifyProduct } from "./shopifyContent";
import { getPricingSource } from "./checkoutFallback";

/** Erreur dont le message peut être montré au client. */
export class CheckoutError extends Error {}

const MAX_LINES = 30;
const MAX_QTY = 20;
const MIN_CHARGE_CENTS = 50; // minimum accepté par Stripe en euros

const toCents = (euros) => Math.round(Number(euros) * 100);

function firstPhoto(product) {
  return product.images?.find((img) => img.url && img.type !== "video")?.url || "";
}

/** Même formule d'arrondi que le panier (lib/cart-context.js) : le prix payé = le prix affiché. */
function tierPrice(fullPrice, qty, tiers) {
  const tier = [...tiers].filter((t) => Number(t.qty) <= qty).sort((a, b) => Number(b.qty) - Number(a.qty))[0];
  const pct = Number(tier?.discountPct) || 0;
  return { pct, price: Math.round(fullPrice * (1 - pct / 100) * 100) / 100 };
}

function resolveLine(line, variantsById, productsById) {
  const found = line.variantId ? variantsById.get(line.variantId) : null;
  if (found) {
    const { product, variant, variantCount } = found;
    if (!variant.availableForSale) throw new CheckoutError(`« ${product.name} » n'est plus disponible.`);
    const label = variant.title && variant.title !== "Default Title" ? variant.title : "";
    return {
      productId: product.id,
      variantId: variant.id,
      name: variantCount > 1 && label ? `${product.name} — ${label}` : product.name,
      // Nom de la version chez le fournisseur : utile pour passer la commande AliExpress.
      supplierVariant: label,
      slug: product.slug,
      image: firstPhoto(product),
      fullPrice: variant.price,
      hideQtyTiers: product.hideQtyTiers,
    };
  }

  // Produit ajouté directement dans l'admin du site (collection "products").
  if (!line.variantId && line.productId) {
    const product = productsById.get(line.productId);
    if (product && Number(product.stock) > 0) {
      return {
        productId: product.id,
        variantId: null,
        name: product.name,
        supplierVariant: "",
        slug: product.slug,
        image: firstPhoto(product),
        fullPrice: Number(product.price),
        hideQtyTiers: product.hideQtyTiers,
      };
    }
  }

  throw new CheckoutError("Un article de votre panier n'est plus disponible. Retirez-le puis réessayez.");
}

export async function quoteCart({ lines, code } = {}) {
  if (!Array.isArray(lines) || !lines.length || lines.length > MAX_LINES) {
    throw new CheckoutError("Votre panier est vide.");
  }

  // Prix lus en direct, ou dans la copie de secours si la base est saturée (lib/checkoutFallback.js).
  const source = await getPricingSource(lines.filter((l) => l?.productId && !l.variantId).map((l) => String(l.productId)));
  const content = source.content;
  const variantsById = new Map();
  const productsById = new Map(Object.entries(source.products));
  for (const entry of catalogEntriesFrom(source.catalog)) {
    const product = mergeShopifyProduct(entry.node, entry.content);
    if (!product) continue;
    if (!productsById.has(product.id)) productsById.set(product.id, product);
    for (const variant of product.variants) {
      variantsById.set(variant.id, { product, variant, variantCount: product.variants.length });
    }
  }

  const tiers = content.qtyTiersEnabled !== false ? content.qtyTiers || [] : [];

  const quoted = [];
  for (const line of lines) {
    const qty = Math.trunc(Number(line?.qty));
    if (!(qty >= 1 && qty <= MAX_QTY)) throw new CheckoutError(`Quantité invalide (${MAX_QTY} maximum par article).`);
    const item = resolveLine(line, variantsById, productsById);
    // La remise par quantité s'applique aux lignes pour lesquelles le panier l'affiche.
    const discounted = Boolean(line.tiered) && !item.hideQtyTiers && tiers.length > 1;
    const { pct, price } = discounted ? tierPrice(item.fullPrice, qty, tiers) : { pct: 0, price: item.fullPrice };
    const { hideQtyTiers, ...rest } = item;
    quoted.push({
      ...rest,
      variant: pct > 0 ? `Pack de ${qty} (-${pct} %)` : "",
      qty,
      price,
      lineCents: toCents(price) * qty,
    });
  }

  const subtotalCents = quoted.reduce((sum, l) => sum + l.lineCents, 0);
  const fullCents = quoted.reduce((sum, l) => sum + toCents(l.fullPrice) * l.qty, 0);

  let discount = null;
  let codeError = "";
  const wanted = String(code || "").trim().toUpperCase().slice(0, 64);
  if (wanted) {
    const promoCode = String(content.promoPopupCode || "BIENVENUE5").trim().toUpperCase();
    const cents = Math.min(toCents(content.promoCodeValue ?? 5), subtotalCents - MIN_CHARGE_CENTS);
    if (wanted === promoCode && cents > 0) discount = { code: promoCode, amount: cents / 100 };
    else codeError = "Ce code n'est pas valable.";
  }

  const amountCents = subtotalCents - (discount ? toCents(discount.amount) : 0);
  if (amountCents < MIN_CHARGE_CENTS) throw new CheckoutError("Montant de commande trop faible.");

  return {
    items: quoted,
    fullSubtotal: fullCents / 100,
    packSavings: (fullCents - subtotalCents) / 100,
    subtotal: subtotalCents / 100,
    discount,
    codeError,
    total: amountCents / 100,
    amountCents,
  };
}
