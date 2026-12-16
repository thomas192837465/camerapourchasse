"use client";

import Link from "@/components/LocaleLink";
import Image from "next/image";
import { CameraIcon } from "./Icons";
import TrustRating from "./TrustRating";
import { useCart } from "@/lib/cart-context";
import { useT, usePrice } from "@/lib/i18n/client";
import { productPath } from "@/lib/productUrl";

export default function ProductCard({ product }) {
  const { addItem } = useCart();
  const t = useT();
  const price = usePrice();
  const photos = (product.images || []).filter((img) => img.url && img.type !== "video");
  const image = photos[0]?.url;
  const image2 = photos[1]?.url;
  const hasDiscount = product.compareAtPrice > product.price;
  const discountPct = hasDiscount ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0;

  function handleAdd(e) {
    e.preventDefault();
    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      image: image || "",
      variant: product.variants?.[0]?.name || "",
      source: product.source,
      shopifyVariantId: product.shopifyVariantId,
    });
  }

  const href = productPath(product);
  const savings = hasDiscount ? product.compareAtPrice - product.price : 0;

  return (
    <article className="product-card">
      <Link className="product-thumb" href={href} tabIndex={-1} aria-hidden="true">
        <span className="product-badges">
          {product.isBestSeller ? <span className="badge">{t("Best-seller")}</span> : null}
          {hasDiscount ? (
            <span className="badge badge-discount">-{discountPct}%</span>
          ) : product.isPromo ? (
            <span className="badge badge-promo">{t("Promo")}</span>
          ) : null}
        </span>
        {image ? (
          <Image
            src={image}
            alt={product.images.find((i) => i.url === image)?.alt || product.name}
            fill
            sizes="(max-width: 640px) 45vw, 280px"
            style={{ objectFit: "contain" }}
            className="product-thumb-main"
          />
        ) : (
          <CameraIcon strokeWidth="1.1" />
        )}
        {image2 ? (
          <Image src={image2} alt="" fill sizes="(max-width: 640px) 45vw, 280px" style={{ objectFit: image2.includes("/demo-photos/s/") ? "cover" : "contain" }} className={`product-thumb-alt${image2.includes("/demo-photos/s/") ? " is-scene" : ""}`} />
        ) : null}
      </Link>
      <div className="product-body">
        <h3>
          <Link href={href}>{product.name}</Link>
        </h3>
        {product.rating?.count ? (
          <TrustRating average={product.rating.average || 0} count={product.rating.count} size="sm" />
        ) : null}
        <div className="product-card-bottom">
          <div className="price">
            {price(product.price)}
            {hasDiscount ? <span className="compare">{price(product.compareAtPrice)}</span> : null}
          </div>
          {savings >= 1 ? <span className="product-savings">{t("Économisez {amount}", { amount: price(savings) })}</span> : null}
        </div>
        <button className="btn btn-dark btn-block btn-sm" onClick={handleAdd}>
          {t("Ajouter au panier")}
        </button>
      </div>
    </article>
  );
}
