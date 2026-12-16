"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "./Icons";
import { useT } from "@/lib/i18n/client";

// Galerie de la fiche produit : vignettes verticales à gauche, grande photo à droite sur fond
// sable, zoom au survol (souris) et plein écran au clic. Les vidéos sont ignorées ici.
export default function ProductGallery({ images = [], name, badges = [], colors = [] }) {
  const t = useT();
  // Une photo par couleur : la couleur choisie passe en tête, les photos des autres couleurs sont
  // retirées de la galerie (restent les mises en situation et les détails).
  const colorImg = Object.fromEntries(colors.filter((c) => c.image).map((c) => [c.name, c.image]));
  const [color, setColor] = useState(colors[0]?.name || "");
  const [active, setActive] = useState(0);
  useEffect(() => {
    const on = (e) => {
      setColor(e.detail);
      if (colorImg[e.detail]) setActive(0);
    };
    window.addEventListener("wt:color", on);
    return () => window.removeEventListener("wt:color", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const colorUrls = new Set(Object.values(colorImg));
  const base = images.filter((i) => i.url && i.type !== "video");
  const photos = colorImg[color]
    ? [{ url: colorImg[color], alt: t("{name}, coloris {color}", { name, color: t(color) }) }, ...base.filter((i) => !colorUrls.has(i.url))]
    : base;
  const [zoom, setZoom] = useState(null);
  const [full, setFull] = useState(false);
  const current = photos[active] || photos[0];
  // Mises en situation (photos de décor) : plein cadre, sans le fondu prévu pour les détourés.
  const isScene = (img) => img?.url?.includes("/demo-photos/s/") || img?.scene;
  const go = (d) => setActive((i) => (i + d + photos.length) % photos.length);

  function onMove(e) {
    const r = e.currentTarget.getBoundingClientRect();
    setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  }

  if (!photos.length) return <div className="pg pg--empty" />;

  return (
    <div className="pg">
      {photos.length > 1 ? (
        <div className="pg-thumbs" role="tablist" aria-label={t("Photos du produit")}>
          {photos.map((img, i) => (
            <button
              key={img.url + i}
              type="button"
              className={i === active ? "is-active" : ""}
              onClick={() => setActive(i)}
              onMouseEnter={() => setActive(i)}
              aria-label={t("Photo {n}", { n: i + 1 })}
            >
              <Image src={img.url} alt="" fill sizes="80px" style={{ objectFit: isScene(img) ? "cover" : "contain" }} className={isScene(img) ? "pg-thumb--scene" : ""} />
            </button>
          ))}
        </div>
      ) : null}

      <div
        className={`pg-main${zoom ? " is-zooming" : ""}`}
        onMouseMove={onMove}
        onMouseLeave={() => setZoom(null)}
        onClick={() => setFull(true)}
        role="button"
        tabIndex={0}
        aria-label={t("Agrandir la photo")}
        onKeyDown={(e) => e.key === "Enter" && setFull(true)}
      >
        {badges.length ? (
          <div className="pg-badges">
            {badges.map((b) => (
              <span key={b} className="pg-badge">
                {b}
              </span>
            ))}
          </div>
        ) : null}
        <Image
          src={current.url}
          alt={current.alt || name}
          fill
          priority
          sizes="(max-width: 960px) 100vw, 640px"
          style={{
            objectFit: isScene(current) ? "cover" : "contain",
            transformOrigin: zoom ? `${zoom.x}% ${zoom.y}%` : "center",
          }}
          className={`pg-main-img${isScene(current) ? " pg-main-img--scene" : ""}`}
        />
        {photos.length > 1 ? (
          <>
            <button type="button" className="pg-nav pg-nav--prev" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label={t("Photo précédente")}>
              <ChevronLeftIcon />
            </button>
            <button type="button" className="pg-nav pg-nav--next" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label={t("Photo suivante")}>
              <ChevronRightIcon />
            </button>
            <span className="pg-count">
              {active + 1} / {photos.length}
            </span>
          </>
        ) : null}
      </div>

      {full ? (
        <div className="pg-full" role="dialog" aria-label={name} onClick={() => setFull(false)}>
          <button type="button" className="pg-full-close" aria-label={t("Fermer")}>
            <CloseIcon />
          </button>
          <div className="pg-full-img" onClick={(e) => e.stopPropagation()}>
            <Image src={current.url} alt={current.alt || name} fill sizes="100vw" style={{ objectFit: "contain" }} />
          </div>
          {photos.length > 1 ? (
            <>
              <button type="button" className="pg-nav pg-nav--prev" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label={t("Photo précédente")}>
                <ChevronLeftIcon />
              </button>
              <button type="button" className="pg-nav pg-nav--next" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label={t("Photo suivante")}>
                <ChevronRightIcon />
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
