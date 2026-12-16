"use client";

import { useEffect, useState } from "react";
import { CloseIcon } from "./Icons";
import { useT } from "@/lib/i18n/client";

// Guides des tailles indicatifs (correspondances usuelles en tailles européennes). Les mesures
// exactes peuvent varier d'un modèle à l'autre : le texte le dit au client.
// i18n-keys
const GUIDES = {
  haut: {
    title: "Vestes, chemises, gilets et hauts",
    how: "Mesurez votre tour de poitrine à l'endroit le plus fort, bras le long du corps, mètre ruban à l'horizontale.",
    cols: ["Taille", "Tour de poitrine", "Équivalent"],
    rows: [
      ["XS", "80 à 88 cm", "34-36"],
      ["S", "88 à 96 cm", "36-38"],
      ["M", "96 à 104 cm", "38-40"],
      ["L", "104 à 112 cm", "40-42"],
      ["XL", "112 à 120 cm", "42-44"],
      ["XXL", "120 à 128 cm", "44-46"],
      ["3XL", "128 à 136 cm", "46-48"],
      ["4XL", "136 à 144 cm", "48-50"],
      ["5XL", "144 à 152 cm", "50-52"],
      ["6XL", "152 à 160 cm", "52-54"],
    ],
  },
  // i18n-keys
  bas: {
    title: "Pantalons et shorts",
    how: "Mesurez votre tour de taille au niveau où vous portez votre pantalon, sans serrer.",
    cols: ["Taille", "Tour de taille", "Taille FR"],
    rows: [
      ["XS", "66 à 72 cm", "34-36"],
      ["S", "72 à 78 cm", "36-38"],
      ["M", "78 à 84 cm", "38-40"],
      ["L", "84 à 90 cm", "40-42"],
      ["XL", "90 à 96 cm", "42-44"],
      ["XXL", "96 à 102 cm", "44-46"],
      ["3XL", "102 à 108 cm", "46-48"],
      ["4XL", "108 à 114 cm", "48-50"],
      ["5XL", "114 à 120 cm", "50-52"],
      ["6XL", "120 à 126 cm", "52-54"],
    ],
  },
  chaussures: {
    title: "Rangers et chaussures",
    how: "Le soir, debout, posez le pied sur une feuille contre un mur et mesurez du talon au bout du plus long orteil. Pour la marche avec chaussettes épaisses, gardez environ 1 cm de marge.",
    cols: ["Pointure EU", "Longueur du pied"],
    rows: [
      ["35", "22,5 cm"], ["36", "23 cm"], ["37", "23,5 cm"], ["38", "24 cm"], ["39", "24,5 cm"], ["40", "25 cm"],
      ["41", "26 cm"], ["42", "26,5 cm"], ["43", "27,5 cm"], ["44", "28 cm"], ["45", "29 cm"], ["46", "29,5 cm"],
      ["47", "30,5 cm"], ["48", "31 cm"],
    ],
  },
  // i18n-keys
  gants: {
    title: "Gants et mitaines",
    how: "Mesurez le tour de la main au niveau des jointures, pouce exclu, main à plat.",
    cols: ["Taille", "Tour de main"],
    rows: [["S", "18 à 19 cm"], ["M", "20 à 21 cm"], ["L", "22 à 23 cm"], ["XL", "24 à 25 cm"]],
  },
  tete: {
    title: "Casquettes, bobs et chapeaux",
    how: "Mesurez le tour de tête juste au-dessus des sourcils et des oreilles. Les modèles réglables s'ajustent avec leur sangle ou leur cordon.",
    cols: ["Taille", "Tour de tête"],
    rows: [["S", "54 à 55 cm"], ["M", "56 à 57 cm"], ["L", "58 à 59 cm"], ["XL", "60 à 61 cm"], ["Réglable", "environ 55 à 60 cm"]],
  },
};

export function hasSizeGuide(type) {
  return Boolean(GUIDES[type]);
}

const ORDER = ["XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL", "5XL", "6XL"];
const norm = (s) => String(s).toUpperCase().replace("2XL", "XXL").replace(/^XXXL$/, "3XL").trim();

// Questions du « trouver ma taille ». Vêtements : taille, poids, coupe. Chaussures : pointure
// habituelle, chaussettes, largeur du pied. Recommandation indicative, ramenée aux tailles proposées.
// i18n-keys
const Q_BODY = [
  { id: "h", q: "Vous mesurez…", opts: [["< 1,65 m", -1], ["1,65 à 1,75 m", 0], ["1,75 à 1,85 m", 0], ["> 1,85 m", 1]] },
  { id: "w", q: "Vous pesez…", opts: [["< 60 kg", 1], ["60 à 75 kg", 2], ["75 à 90 kg", 3], ["90 à 105 kg", 4], ["> 105 kg", 5]] },
  { id: "f", q: "Vous aimez porter…", opts: [["Près du corps", 0], ["Normal", 0], ["Ample, avec une couche dessous", 1]] },
];
const Q_FEET = [
  { id: "p", q: "Votre pointure habituelle", opts: ["36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46", "47"].map((v) => [v, Number(v)]) },
  { id: "c", q: "Avec des chaussettes épaisses ?", opts: [["Non", 0], ["Oui", 1]] },
  { id: "l", q: "Vos pieds sont plutôt larges ?", opts: [["Non", 0], ["Oui", 1]] },
];

function recommend(type, a, sizes) {
  if (type === "chaussures") {
    if (a.p == null) return null;
    const want = a.p + ((a.c || 0) + (a.l || 0) > 0 ? 1 : 0);
    const nums = sizes.map((s) => [s, parseInt(s, 10)]).filter(([, n]) => !Number.isNaN(n));
    if (!nums.length) return null;
    return (nums.find(([, n]) => n >= want) || nums[nums.length - 1])[0];
  }
  if (a.w == null || a.h == null || a.f == null) return null;
  const idx = Math.max(0, Math.min(ORDER.length - 1, a.w + a.h + a.f));
  const offered = sizes.map((s) => [s, ORDER.indexOf(norm(s))]).filter(([, i]) => i >= 0);
  if (!offered.length) return null;
  return (offered.find(([, i]) => i >= idx) || offered[offered.length - 1])[0];
}

export default function SizeGuide({ type, sizes = [], onClose, onPick }) {
  const t = useT();
  const quiz = type === "chaussures" ? Q_FEET : type === "haut" || type === "bas" ? Q_BODY : null;
  const [answers, setAnswers] = useState({});
  const [showTable, setShowTable] = useState(!quiz);
  const rec = quiz ? recommend(type, answers, sizes) : null;
  const g = GUIDES[type];
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", k);
      document.body.style.overflow = "";
    };
  }, [onClose]);
  if (!g) return null;
  const offered = new Set(sizes.map((s) => s.toUpperCase().replace("2XL", "XXL")));

  return (
    <div className="sg-overlay" onClick={onClose}>
      <div className="sg" role="dialog" aria-label={t("Guide des tailles")} onClick={(e) => e.stopPropagation()}>
        <div className="sg-head">
          <p>{quiz ? t("Trouver ma taille") : t("Guide des tailles")}</p>
          <button type="button" onClick={onClose} aria-label={t("Fermer")}>
            <CloseIcon />
          </button>
        </div>
        <div className="sg-body">
          {quiz ? (
            <div className="sgq">
              {quiz.map((q) => (
                <div key={q.id} className="sgq-q">
                  <p>{t(q.q)}</p>
                  <div className="sgq-opts">
                    {q.opts.map(([label, v]) => (
                      <button
                        key={label}
                        type="button"
                        className={answers[q.id] === v && answers[q.id + "_l"] === label ? "is-on" : ""}
                        onClick={() => setAnswers((x) => ({ ...x, [q.id]: v, [q.id + "_l"]: label }))}
                      >
                        {t(label)}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {rec ? (
                <div className="sgq-res">
                  <div>
                    <span>{t("Nous vous conseillons")}</span>
                    <strong>{t(rec)}</strong>
                  </div>
                  {onPick ? (
                    <button type="button" onClick={() => onPick(rec)}>
                      {t("Choisir cette taille")}
                    </button>
                  ) : null}
                </div>
              ) : (
                <p className="sgq-hint">{t("Répondez aux questions pour voir la taille conseillée.")}</p>
              )}
              <button type="button" className="sgq-table" onClick={() => setShowTable((v) => !v)}>
                {showTable ? t("Masquer le tableau des tailles") : t("Voir le tableau des tailles")}
              </button>
            </div>
          ) : null}
          {showTable ? (
          <>
          <h3>{t(g.title)}</h3>
          <p className="sg-how">
            <strong>{t("Comment mesurer :")}</strong> {t(g.how)}
          </p>
          <table>
            <thead>
              <tr>
                {g.cols.map((c) => (
                  <th key={c}>{t(c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {g.rows.map((r) => (
                <tr key={r[0]} className={offered.has(r[0].toUpperCase()) ? "is-offered" : ""}>
                  {r.map((v, i) => (
                    <td key={i}>{t(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          </>
          ) : null}
          <p className="sg-note">
            {t("Correspondances indicatives : la coupe peut varier d'un modèle à l'autre. Entre deux tailles, prenez la plus grande. Une taille ne convient pas ? Vous avez 14 jours pour nous la retourner.")}
          </p>
        </div>
      </div>
    </div>
  );
}
