"use client";

import { useState } from "react";
import { renderRichText } from "@/lib/richText";
import { useT } from "@/lib/i18n/client";

// Guide d'achat sous la grille d'une page catégorie, construit à partir des blocs de contenu :
//  - les paragraphes avant le premier titre forment l'introduction (avec la photo de la catégorie) ;
//  - chaque titre H2 ouvre une partie numérotée, listée dans le sommaire « Dans ce guide » ;
//  - le bloc FAQ (et son titre) part dans un encadré « Questions fréquentes » à part.
// Les deux premières parties sont visibles, la suite se déplie : tout le texte est dans le HTML
// envoyé (lisible par Google), seul l'affichage est replié.
const OPEN_SECTIONS = 2;

function Rich({ text, as: Tag = "p", className }) {
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: renderRichText(text) }} />;
}

function Block({ block }) {
  if (block.type === "subheading") return block.text ? <h3 className="guide-h3">{block.text}</h3> : null;
  if (block.type === "paragraph") return block.text ? <Rich text={block.text} /> : null;
  if (block.type === "table") {
    const rows = (block.rows || []).filter((r) => r.label || r.value);
    if (!rows.length) return null;
    return (
      <div className="guide-table">
        {block.title ? <p className="guide-table-title">{block.title}</p> : null}
        {block.intro ? <Rich text={block.intro} className="guide-table-intro" /> : null}
        <dl>
          {rows.map((r, i) => (
            <div key={i}>
              <dt>{r.label}</dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }
  return null;
}

export default function CategoryGuide({ blocks, name, image }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  if (!blocks?.length) return null;

  const lead = [];
  const sections = [];
  let faq = null;
  let faqTitle = t("Questions fréquentes");

  blocks.forEach((b, i) => {
    if (b.type === "faq") {
      faq = (b.items || []).filter((f) => f.question && f.answer);
      return;
    }
    if (b.type === "heading") {
      // Le titre placé juste avant la FAQ lui sert d'intitulé.
      if (blocks[i + 1]?.type === "faq") {
        faqTitle = b.text || faqTitle;
        return;
      }
      sections.push({ id: `guide-${b.id || i}`, title: b.text, blocks: [] });
      return;
    }
    if (sections.length) sections[sections.length - 1].blocks.push(b);
    else lead.push(b);
  });

  const hidden = sections.length > OPEN_SECTIONS + 1 && !open;

  function goTo(e, id) {
    e.preventDefault();
    setOpen(true);
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  return (
    <section className="guide" aria-label={t("Guide : {name}", { name })}>
      <div className={`guide-intro${image ? "" : " guide-intro--noimg"}`}>
        <div className="guide-intro-text">
          <h2 className="guide-title">{t("Bien choisir : {name}", { name: name.toLowerCase() })}</h2>
          {lead.map((b, i) => (
            <Block key={i} block={b} />
          ))}
        </div>
        {image ? (
          <div className="guide-intro-media">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt="" loading="lazy" />
          </div>
        ) : null}
      </div>

      <div className="guide-body">
        {sections.length > 1 ? (
          <nav className="guide-toc" aria-label={t("Dans ce guide")}>
            <p className="guide-toc-title">{t("Dans ce guide")}</p>
            <ol>
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} onClick={(e) => goTo(e, s.id)}>
                    {s.title}
                  </a>
                </li>
              ))}
              {faq?.length ? (
                <li>
                  <a href="#guide-faq" onClick={(e) => goTo(e, "guide-faq")}>
                    {faqTitle}
                  </a>
                </li>
              ) : null}
            </ol>
          </nav>
        ) : null}

        <div className={`guide-sections${hidden ? " is-collapsed" : ""}`}>
          {sections.map((s, n) => (
            <article className={`guide-section${hidden && n >= OPEN_SECTIONS ? " is-folded" : ""}`} id={s.id} key={s.id}>
              <span className="guide-num" aria-hidden="true">
                {String(n + 1).padStart(2, "0")}
              </span>
              <div className="guide-section-body">
                <h2 className="guide-h2">{s.title}</h2>
                {s.blocks.map((b, i) => (
                  <Block key={i} block={b} />
                ))}
              </div>
            </article>
          ))}
          {hidden ? (
            <div className="guide-more">
              <button type="button" className="btn" onClick={() => setOpen(true)}>
                {t("Lire la suite du guide ({n} parties)", { n: sections.length - OPEN_SECTIONS })}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {faq?.length ? (
        <div className="guide-faq" id="guide-faq">
          <div className="guide-faq-head">
            <h2 className="guide-title">{faqTitle}</h2>
            <p>{t("Une question qui n'est pas ici ? Écrivez-nous depuis la page contact, on vous répond.")}</p>
          </div>
          <div className="guide-faq-list">
            {faq.map((f, i) => (
              <details key={i} className="guide-faq-item" open={i === 0}>
                <summary>{f.question}</summary>
                <Rich text={f.answer} />
              </details>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
