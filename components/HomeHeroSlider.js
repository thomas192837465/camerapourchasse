"use client";

import { useEffect, useState } from "react";
import Link from "@/components/LocaleLink";
import Image from "next/image";
import { useT } from "@/lib/i18n/client";

/**
 * Bannière d'accueil qui défile (15/12/2026). Diapositives : `content.homeSlides`
 * ([{ eyebrow, title, subtitle, button, href, image: { url, alt } }]).
 * Défilement toutes les 6 s, en pause au survol ; aucun défilement si l'utilisateur
 * a demandé de réduire les animations.
 */
export default function HomeHeroSlider({ slides }) {
  const t = useT();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;

  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), 6000);
    return () => clearTimeout(timer);
  }, [index, paused, count]);

  const go = (i) => setIndex((i + count) % count);

  return (
    <section className="container hero-slider-wrap">
      <div
        className="hero-slider"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        aria-roledescription={t("carrousel")}
      >
        {slides.map((s, i) => (
          <div key={i} className={`hero-slide${s.image?.url ? " hero-slide--photo" : ""}${i === index ? " is-active" : ""}`} aria-hidden={i !== index}>
            {s.image?.url ? (
              <Image className="hero-slide-bg" src={s.image.url} alt={s.image.alt || ""} fill sizes="(max-width: 1400px) 100vw, 1400px" quality={85} priority={i === 0} />
            ) : null}
            <div className="hero-slide-text">
              {s.eyebrow ? <p className="hero-slide-eyebrow">{s.eyebrow}</p> : null}
              {i === 0 ? <h1 className="hero-slide-title">{s.title}</h1> : <h2 className="hero-slide-title">{s.title}</h2>}
              {s.subtitle ? <p className="hero-slide-sub">{s.subtitle}</p> : null}
              <Link href={s.href || "/produits"} className="btn btn-primary btn-lg" tabIndex={i === index ? 0 : -1}>
                {s.button || t("Découvrir")}
              </Link>
            </div>
            {s.image?.url ? null : <div className="hero-slide-products">
              {(s.products || []).slice(0, 3).map((p, k) => (
                <Link key={k} href={p.href || s.href || "/produits"} className="hero-slide-product" tabIndex={-1}>
                  <Image src={p.url} alt={p.alt || ""} fill sizes="(max-width: 760px) 33vw, 300px" quality={90} priority={i === 0} />
                </Link>
              ))}
            </div>}
          </div>
        ))}
        {count > 1 ? (
          <>
            <button type="button" className="hero-arrow hero-arrow--prev" onClick={() => go(index - 1)} aria-label={t("Bannière précédente")}>‹</button>
            <button type="button" className="hero-arrow hero-arrow--next" onClick={() => go(index + 1)} aria-label={t("Bannière suivante")}>›</button>
            <div className="hero-dots">
              {slides.map((_, i) => (
                <button key={i} type="button" className={i === index ? "is-active" : ""} onClick={() => go(i)} aria-label={t("Bannière {n}", { n: i + 1 })} />
              ))}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
