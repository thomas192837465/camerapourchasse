"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useCart } from "@/lib/cart-context";
import { formatPrice } from "@/lib/format";
import { productPath } from "@/lib/productUrl";
import TrustRating from "./TrustRating";
import DeliveryEstimate from "./DeliveryEstimate";
import SizeGuide, { hasSizeGuide } from "./SizeGuide";
import { CheckIcon } from "./Icons";

const roundPrice = (n) => Math.round(n * 100) / 100;

function Swatches({ colors, value, onChange, small }) {
  return (
    <div className={`bb-swatches${small ? " bb-swatches--sm" : ""}`} role="radiogroup" aria-label="Couleur">
      {colors.map((c) => (
        <button
          key={c.name}
          type="button"
          role="radio"
          aria-checked={value === c.name}
          className={value === c.name ? "is-active" : ""}
          onClick={() => onChange(c.name)}
          title={c.name}
        >
          <span style={{ background: c.swatch }} />
          <em>{c.name}</em>
        </button>
      ))}
    </div>
  );
}

function SizeButtons({ sizes, value, onChange, error }) {
  return (
    <div className={`bb-sizes${error ? " has-error" : ""}`} role="radiogroup" aria-label="Taille">
      {sizes.map((s) => (
        <button key={s} type="button" role="radio" aria-checked={value === s} className={value === s ? "is-active" : ""} onClick={() => onChange(s)}>
          {s}
        </button>
      ))}
    </div>
  );
}

/**
 * Bloc d'achat des produits du catalogue (hors caméras Shopify) : couleur, taille + guide des
 * tailles, lots de 1/2/3 articles (avec une taille et une couleur par article), compléments
 * « souvent achetés ensemble ». Un lot part dans le panier en UNE ligne (quantité = nombre
 * d'articles, détail des tailles dans le libellé) pour que la remise de lot reste calculée au paiement.
 */
export default function ProductBuyBox({ product, qtyTiers = [], texts: T = {}, bundle = [], sizeGuide }) {
  const { addItem } = useCart();
  const opt = product.options || {};
  const colors = opt.colors || [];
  const sizes = opt.sizes || [];
  const fixedSize = sizes.length === 1;
  const needsSize = sizes.length > 1;
  const sizeLabel = opt.sizeLabel || "Taille";
  const tiers = product.hideQtyTiers ? [] : (qtyTiers || []).filter((t) => Number(t.qty) >= 1).sort((a, b) => a.qty - b.qty);
  const useTiers = tiers.length > 1;

  const [n, setN] = useState(useTiers ? Number(tiers[0].qty) : 1);
  const [items, setItems] = useState(() => [{ color: colors[0]?.name || "", size: fixedSize ? sizes[0] : "" }]);
  const [qty, setQty] = useState(1);
  const [missing, setMissing] = useState(false);
  const [guide, setGuide] = useState(false);
  const [added, setAdded] = useState(false);
  const [extras, setExtras] = useState(() => Object.fromEntries(bundle.map((b) => [b.slug, { on: false, size: (b.options?.sizes || []).length === 1 ? b.options.sizes[0] : "", color: b.options?.colors?.[0]?.name || "" }])));
  const buyRef = useRef(null);
  const [sticky, setSticky] = useState(false);

  useEffect(() => {
    const check = () => buyRef.current && setSticky(buyRef.current.getBoundingClientRect().bottom < 0);
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);

  // Le nombre de lignes « article » suit le lot choisi ; on garde les choix déjà faits.
  function chooseTier(count) {
    setN(count);
    setItems((prev) => Array.from({ length: count }, (_, i) => prev[i] || { ...prev[0], size: fixedSize ? sizes[0] : prev[0].size }));
  }
  const setItem = (i, patch) => {
    setMissing(false);
    // La galerie affiche la photo de la couleur choisie (événement écouté par ProductGallery).
    if (patch.color) window.dispatchEvent(new CustomEvent("wt:color", { detail: patch.color }));
    setItems((prev) => prev.map((it, k) => (k === i ? { ...it, ...patch } : it)));
  };

  const pct = useTiers ? Number(tiers.find((t) => Number(t.qty) === n)?.discountPct) || 0 : 0;
  const unit = roundPrice(product.price * (1 - pct / 100));
  const count = useTiers ? n : qty;
  const extrasTotal = bundle.filter((b) => extras[b.slug]?.on).reduce((s, b) => s + b.price, 0);
  const total = unit * count + extrasTotal;
  const compare = product.compareAtPrice > product.price ? product.compareAtPrice : null;

  const label = (it) => [colors.length ? it.color : "", needsSize ? it.size : ""].filter(Boolean).join(" ");

  function handleAdd() {
    const lacking = needsSize && items.slice(0, useTiers ? n : 1).some((it) => !it.size);
    const extraLacking = bundle.some((b) => extras[b.slug]?.on && (b.options?.sizes || []).length > 1 && !extras[b.slug].size);
    if (lacking || extraLacking) {
      setMissing(true);
      buyRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const chosen = useTiers ? items.slice(0, n) : items.slice(0, 1);
    const variant = useTiers && n > 1 ? chosen.map(label).filter(Boolean).join(" · ") : label(chosen[0]);
    addItem(
      {
        productId: product.id,
        name: product.name,
        price: unit,
        fullPrice: product.price,
        tiers: useTiers ? tiers.map((t) => ({ qty: Number(t.qty), discountPct: Number(t.discountPct) || 0 })) : undefined,
        image: product.images?.find((i) => i.url && i.type !== "video")?.url || "",
        variant,
        source: product.source,
      },
      count
    );
    bundle.forEach((b) => {
      const e = extras[b.slug];
      if (!e?.on) return;
      addItem(
        {
          productId: b.id,
          name: b.name,
          price: b.price,
          image: b.images?.find((i) => i.url)?.url || "",
          variant: [b.options?.colors?.length ? e.color : "", (b.options?.sizes || []).length > 1 ? e.size : ""].filter(Boolean).join(" "),
          source: b.source,
        },
        1
      );
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 2200);
  }

  const badges = [];
  if (product.isBestSeller) badges.push("Best-seller");

  return (
    <div className="bb">
      <div className="bb-top">
        {badges.map((b) => (
          <span key={b} className="bb-badge">
            {b}
          </span>
        ))}
        {product.rating?.count ? (
          <a href="#avis" className="bb-rating">
            <TrustRating average={product.rating.average} count={product.rating.count} size="sm" />
          </a>
        ) : null}
      </div>
      <h1 className="bb-title">{product.name}</h1>
      <div className="bb-price">
        <strong>{formatPrice(product.price)}</strong>
        {compare ? (
          <>
            <s>{formatPrice(compare)}</s>
            <span className="bb-save">-{Math.round((1 - product.price / compare) * 100)}%</span>
          </>
        ) : null}
        <small>TTC</small>
      </div>
      {product.shortDescription ? <p className="bb-lead">{product.shortDescription}</p> : null}

      {product.features?.length ? (
        <ul className="bb-features">
          {product.features.slice(0, 4).map((f) => (
            <li key={f}>
              <CheckIcon /> {f}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="bb-options" ref={buyRef}>
        {/* Lot de 1 : choix directs. Lot de 2-3 : une ligne par article. */}
        {!useTiers || n === 1 ? (
          <>
            {colors.length ? (
              <div className="bb-field">
                <p className="bb-label">
                  Couleur : <strong>{items[0].color}</strong>
                </p>
                <Swatches colors={colors} value={items[0].color} onChange={(c) => setItem(0, { color: c })} />
              </div>
            ) : opt.colorFixed ? (
              <p className="bb-label">
                Couleur : <strong>{opt.colorFixed}</strong>
              </p>
            ) : null}
            {needsSize ? (
              <div className="bb-field">
                <div className="bb-label-row">
                  <p className="bb-label">
                    {sizeLabel} : <strong>{items[0].size || "à choisir"}</strong>
                  </p>
                  {hasSizeGuide(sizeGuide) ? (
                    <button type="button" className="bb-guide-link" onClick={() => setGuide(true)}>
                      {sizeGuide === "haut" || sizeGuide === "bas" || sizeGuide === "chaussures" ? "Trouver ma taille" : "Guide des tailles"}
                    </button>
                  ) : null}
                </div>
                <SizeButtons sizes={sizes} value={items[0].size} onChange={(s) => setItem(0, { size: s })} error={missing && !items[0].size} />
              </div>
            ) : fixedSize ? (
              <p className="bb-label">
                {sizeLabel} : <strong>{sizes[0]}</strong>
              </p>
            ) : null}
          </>
        ) : null}

        {useTiers ? (
          <div className="bb-field">
            <p className="bb-label">Quantité</p>
            <div className="lots" role="radiogroup" aria-label="Lot">
              {tiers.map((t) => {
                const k = Number(t.qty);
                const p = Number(t.discountPct) || 0;
                const u = roundPrice(product.price * (1 - p / 100));
                const full = roundPrice(product.price * k);
                const on = n === k;
                return (
                  <div key={k} className={`lot${on ? " is-on" : ""}`}>
                    <button type="button" role="radio" aria-checked={on} className="lot-head" onClick={() => chooseTier(k)}>
                      <span className="lot-radio" aria-hidden="true" />
                      <span className="lot-name">
                        {k === 1 ? "1 article" : `Lot de ${k}`}
                        {p ? <em className="lot-pct">-{p} %</em> : null}
                        {t.badge ? <span className="lot-badge">{t.badge}</span> : null}
                        <small>
                          {p ? (
                            <>
                              {formatPrice(u)} l&apos;unité · <b>vous économisez {formatPrice(full - u * k)}</b>
                            </>
                          ) : (
                            "Prix normal"
                          )}
                        </small>
                      </span>
                      <span className="lot-price">
                        {formatPrice(u * k)}
                        {p ? <s>{formatPrice(full)}</s> : null}
                      </span>
                    </button>
                    {on && k > 1 && (colors.length || needsSize) ? (
                      <div className="lot-items">
                        {items.slice(0, k).map((it, i) => (
                          <div className="lot-item" key={i}>
                            <span className="lot-item-n">Article {i + 1}</span>
                            {colors.length ? (
                              <select value={it.color} onChange={(e) => setItem(i, { color: e.target.value })} aria-label={`Couleur de l'article ${i + 1}`}>
                                {colors.map((c) => (
                                  <option key={c.name}>{c.name}</option>
                                ))}
                              </select>
                            ) : null}
                            {needsSize ? (
                              <select
                                value={it.size}
                                onChange={(e) => setItem(i, { size: e.target.value })}
                                className={missing && !it.size ? "has-error" : ""}
                                aria-label={`${sizeLabel} de l'article ${i + 1}`}
                              >
                                <option value="">{sizeLabel}</option>
                                {sizes.map((sz) => (
                                  <option key={sz}>{sz}</option>
                                ))}
                              </select>
                            ) : null}
                          </div>
                        ))}
                        {needsSize && hasSizeGuide(sizeGuide) ? (
                          <button type="button" className="bb-guide-link" onClick={() => setGuide(true)}>
                            {sizeGuide === "haut" || sizeGuide === "bas" || sizeGuide === "chaussures" ? "Trouver ma taille" : "Guide des tailles"}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {missing ? <p className="bb-error">Choisissez {needsSize ? `la ${sizeLabel.toLowerCase()}` : "les options"} de chaque article pour continuer.</p> : null}
      </div>

      {bundle.length ? (
        <div className="fbt">
          <p className="fbt-title">Souvent achetés ensemble</p>
          {bundle.map((b) => {
            const e = extras[b.slug];
            const bSizes = b.options?.sizes || [];
            const toggle = () => setExtras((x) => ({ ...x, [b.slug]: { ...e, on: !e.on } }));
            return (
              <div key={b.slug} className={`fbt-row${e.on ? " is-on" : ""}`}>
                <Link href={productPath(b)} className="fbt-img">
                  {b.images?.[0]?.url ? <Image src={b.images[0].url} alt="" fill sizes="48px" style={{ objectFit: "contain" }} /> : null}
                </Link>
                <div className="fbt-text">
                  <Link href={productPath(b)}>{b.name}</Link>
                  <span>{formatPrice(b.price)}</span>
                  {e.on && bSizes.length > 1 ? (
                    <select
                      className={`fbt-size${missing && !e.size ? " has-error" : ""}`}
                      value={e.size}
                      onChange={(ev) => setExtras((x) => ({ ...x, [b.slug]: { ...e, size: ev.target.value } }))}
                    >
                      <option value="">{b.options.sizeLabel || "Taille"}</option>
                      {bSizes.map((sz) => (
                        <option key={sz}>{sz}</option>
                      ))}
                    </select>
                  ) : null}
                </div>
                <button type="button" className="fbt-btn" aria-pressed={e.on} onClick={toggle}>
                  {e.on ? (
                    <>
                      <CheckIcon /> Ajouté
                    </>
                  ) : (
                    "+ Ajouter"
                  )}
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="bb-buy">
        {!useTiers ? (
          <div className="bb-qty">
            <button type="button" onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Moins">
              −
            </button>
            <span>{qty}</span>
            <button type="button" onClick={() => setQty(qty + 1)} aria-label="Plus">
              +
            </button>
          </div>
        ) : null}
        <button type="button" className="bb-atc" onClick={handleAdd}>
          {added ? (
            T.atcAddedLabel || "Ajouté au panier ✓"
          ) : (
            <>
              <span>{T.atcLabel || "Ajouter au panier"}</span>
              <span className="bb-atc-price">{formatPrice(total)}</span>
            </>
          )}
        </button>
      </div>
      {product.stock > 0 ? (
        <p className="bb-stock">
          <span aria-hidden="true" /> En stock, expédié avec suivi
        </p>
      ) : null}
      <DeliveryEstimate />

      <ul className="bb-reassure">
        <li>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v8H3zM14 10h4l3 3v2h-7z" /><circle cx="7" cy="17" r="1.8" /><circle cx="17" cy="17" r="1.8" /></svg>
          <span><strong>Livraison offerte</strong> sans minimum d&apos;achat</span>
        </li>
        <li>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" /></svg>
          <span><strong>14 jours</strong> pour changer d&apos;avis</span>
        </li>
        <li>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
          <span><strong>Paiement sécurisé</strong> carte bancaire</span>
        </li>
        <li>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13v-1a8 8 0 0 1 16 0v1M4 13h3v5H4zM17 13h3v5h-3z" /></svg>
          <span><strong>SAV en France</strong> par e-mail</span>
        </li>
      </ul>

      {guide ? <SizeGuide
          type={sizeGuide}
          sizes={sizes}
          onClose={() => setGuide(false)}
          onPick={(sz) => {
            setMissing(false);
            setItems((prev) => prev.map((it) => ({ ...it, size: sz })));
            setGuide(false);
          }}
        /> : null}

      <div className={`pd-sticky-bar${sticky ? " visible" : ""}`}>
        <div className="pd-sticky-info">
          <span className="pd-sticky-name">{product.name}</span>
          <span className="pd-sticky-price">{formatPrice(total)}</span>
        </div>
        <button className="btn btn-accent" onClick={handleAdd}>
          {added ? T.atcAddedLabel || "Ajouté ✓" : T.atcLabel || "Ajouter au panier"}
        </button>
      </div>
    </div>
  );
}
