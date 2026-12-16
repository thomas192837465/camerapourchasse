"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { addSubscriber } from "@/lib/subscribers";
import { CONSENT_DECIDED_EVENT, consentDecided } from "@/lib/gtag";
import { CloseIcon } from "./Icons";
import { storeDiscountCode } from "@/lib/discountCode";
import { useT, useLocalePath } from "@/lib/i18n/client";

const SEEN_KEY = "wt_promo_popup_seen";
const DELAY_MS = 15000;

// Dessin de la couche à gratter : sable, hachures, un fusil stylisé et « GRATTEZ ».
function paintCover(ctx, w, h, label) {
  ctx.globalCompositeOperation = "source-over";
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#c9b98e");
  g.addColorStop(1, "#a89668");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(29,31,20,.08)";
  ctx.lineWidth = 2;
  for (let x = -h; x < w; x += 9) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + h, 0);
    ctx.stroke();
  }
  // Fusil (silhouette simple) centré.
  ctx.save();
  ctx.translate(w / 2, h / 2 - 8);
  const s = w / 150;
  ctx.scale(s, s);
  ctx.fillStyle = "#1d1f14";
  ctx.beginPath();
  ctx.moveTo(-62, -4); // crosse
  ctx.lineTo(-30, -6);
  ctx.lineTo(-22, -9);
  ctx.lineTo(48, -9); // canon
  ctx.lineTo(64, -9);
  ctx.lineTo(64, -5);
  ctx.lineTo(-6, -4);
  ctx.lineTo(-12, 2);
  ctx.lineTo(-18, 2);
  ctx.lineTo(-22, -2);
  ctx.lineTo(-34, 1);
  ctx.lineTo(-60, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-8, -14, 22, 4); // lunette
  ctx.restore();
  ctx.fillStyle = "#1d1f14";
  ctx.font = `700 ${Math.round(w / 10)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(label, w / 2, h - 18);
}

function ScratchCard({ onDone, done }) {
  const t = useT();
  const coverLabel = t("GRATTEZ");
  const ref = useRef(null);
  const drawing = useRef(false);

  useEffect(() => {
    const c = ref.current;
    const dpr = window.devicePixelRatio || 1;
    const { width, height } = c.getBoundingClientRect();
    c.width = width * dpr;
    c.height = height * dpr;
    const ctx = c.getContext("2d");
    ctx.scale(dpr, dpr);
    paintCover(ctx, width, height, coverLabel);
    // Dessiné une seule fois : la langue ne change pas sans rechargement de la page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function scratch(e) {
    if (!drawing.current || done) return;
    const c = ref.current;
    const r = c.getBoundingClientRect();
    const ctx = c.getContext("2d");
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(e.clientX - r.left, e.clientY - r.top, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Part grattée (échantillonnage) : au-delà de 45 %, la case se dévoile entièrement.
  function check() {
    drawing.current = false;
    const c = ref.current;
    const data = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let clear = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 64) {
      total += 1;
      if (data[i] === 0) clear += 1;
    }
    if (clear / total > 0.45) onDone();
  }

  return (
    <div className={`scratch-card${done ? " is-done" : ""}`}>
      <div className="scratch-prize">
        <strong>{t("5 €")}</strong>
        <span>{t("offerts")}</span>
      </div>
      <canvas
        ref={ref}
        className="scratch-cover"
        onPointerDown={(e) => {
          drawing.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          scratch(e);
        }}
        onPointerMove={scratch}
        onPointerUp={check}
        onPointerCancel={check}
        aria-label={t("Case à gratter")}
      />
    </div>
  );
}

// Popup « grattez et gagnez » : 15 secondes après l'arrivée (une fois le choix cookies fait),
// trois cases à gratter ; les trois révèlent 5 €, puis le visiteur laisse son e-mail pour recevoir
// le code. Une seule apparition par visiteur. Bouton de refus explicite, pas de bouton flottant.
export default function PromoPopup({ content }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState("scratch");
  const [revealed, setRevealed] = useState([false, false, false]);
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const t = useT();
  const lp = useLocalePath();
  const onCheckout = usePathname().startsWith(lp("/commande"));

  useEffect(() => {
    if (content.promoPopupEnabled === false || onCheckout) return undefined;
    try {
      if (localStorage.getItem(SEEN_KEY)) return undefined;
    } catch {
      return undefined;
    }
    let timer;
    const arm = () => {
      timer = setTimeout(() => {
        if (document.querySelector(".cart-drawer.open")) return;
        setOpen(true);
      }, DELAY_MS);
    };
    if (consentDecided()) {
      arm();
      return () => clearTimeout(timer);
    }
    window.addEventListener(CONSENT_DECIDED_EVENT, arm, { once: true });
    return () => {
      window.removeEventListener(CONSENT_DECIDED_EVENT, arm);
      clearTimeout(timer);
    };
  }, [content.promoPopupEnabled, onCheckout]);

  useEffect(() => {
    if (step === "scratch" && revealed.every(Boolean)) {
      const timer = setTimeout(() => setStep("won"), 700);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [revealed, step]);

  function close() {
    setOpen(false);
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {}
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await addSubscriber(email, "popup");
      const res = await fetch("/api/promo-signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.code) storeDiscountCode(data.code);
      try {
        localStorage.setItem(SEEN_KEY, "1");
      } catch {}
      setStep("success");
    } catch (err) {
      setError(err.message || t("Une erreur est survenue, réessayez."));
    } finally {
      setSubmitting(false);
    }
  }

  if (onCheckout || !open) return null;

  return (
    <div className="promo-popup-overlay" onClick={close}>
      <div className="promo-popup scratch-popup" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("Jeu à gratter")}>
        <button type="button" className="promo-popup-close" onClick={close} aria-label={t("Fermer")}>
          <CloseIcon />
        </button>

        {step === "scratch" ? (
          <div className="scratch-body">
            <h2 className="scratch-title">{t("Grattez les trois cases")}</h2>
            <p className="scratch-text">{t("Trois fois le même montant ? Il est pour vous, sur votre première commande.")}</p>
            <div className="scratch-grid">
              {[0, 1, 2].map((i) => (
                <ScratchCard key={i} done={revealed[i]} onDone={() => setRevealed((r) => r.map((v, k) => (k === i ? true : v)))} />
              ))}
            </div>
            <button type="button" className="scratch-refuse" onClick={close}>
              {t("Je ne veux pas de réduction")}
            </button>
          </div>
        ) : null}

        {step === "won" ? (
          <div className="scratch-body">
            <h2 className="scratch-title">{t("5 € offerts sur votre première commande")}</h2>
            <p className="scratch-text">{t("Indiquez votre e-mail : on vous envoie votre code tout de suite.")}</p>
            <form onSubmit={handleSubmit} className="scratch-form">
              <input type="email" required placeholder={t("votre@email.fr")} value={email} onChange={(e) => setEmail(e.target.value)} />
              <button type="submit" disabled={submitting}>
                {submitting ? t("Envoi…") : t("Recevoir mon code")}
              </button>
            </form>
            {error ? <p className="promo-popup-error">{error}</p> : null}
            <button type="button" className="scratch-refuse" onClick={close}>
              {t("Je ne veux pas de réduction")}
            </button>
          </div>
        ) : null}

        {step === "success" ? (
          <div className="scratch-body">
            <h2 className="scratch-title">{t("Votre code vous attend dans vos e-mails")}</h2>
            <p className="scratch-text">{t("Pensez à regarder dans les courriers indésirables si vous ne le voyez pas.")}</p>
            <button type="button" className="scratch-cta" onClick={close}>
              {t("Continuer mes achats")}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
