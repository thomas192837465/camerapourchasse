import Link from "@/components/LocaleLink";
import Image from "next/image";
import { t, price } from "@/lib/i18n/server";
import { productPath } from "@/lib/productUrl";

// Bannière de Noël (affichée du 15 novembre au 31 décembre). Uniquement les offres réelles du
// site : remise sur les lots (réglage qtyTiers), livraison offerte, retours 14 jours. À droite,
// trois vrais produits présentés en idées cadeaux, sous un ruban rouge, avec de la neige qui tombe.
export function isHolidaySeason(d = new Date()) {
  const m = d.getMonth() + 1;
  return m === 12 || (m === 11 && d.getDate() >= 15);
}

const firstImage = (p) => p.images?.find((i) => i.url && i.type !== "video")?.url;

function Bow() {
  return (
    <svg className="xm-bow" viewBox="0 0 120 80" aria-hidden="true">
      <path d="M60 40 C40 10, 8 8, 10 30 C12 50, 40 48, 60 40Z" fill="#b3261e" />
      <path d="M60 40 C80 10, 112 8, 110 30 C108 50, 80 48, 60 40Z" fill="#b3261e" />
      <path d="M60 40 C46 22, 24 20, 24 30 C24 40, 44 42, 60 40Z" fill="#8f1d17" opacity=".55" />
      <path d="M60 40 C74 22, 96 20, 96 30 C96 40, 76 42, 60 40Z" fill="#8f1d17" opacity=".55" />
      <path d="M56 42 L40 78 L50 74 L58 80 L60 44Z" fill="#9c211b" />
      <path d="M64 42 L80 78 L70 74 L62 80 L60 44Z" fill="#b3261e" />
      <rect x="51" y="31" width="18" height="18" rx="6" fill="#c9302a" />
    </svg>
  );
}

export default function HomeHoliday({ tiers = [], gifts = [] }) {
  const best = [...tiers].sort((a, b) => (Number(b.discountPct) || 0) - (Number(a.discountPct) || 0))[0];
  const second = tiers.find((x) => Number(x.qty) === 2 && Number(x.discountPct));
  return (
    <section className="container">
      <div className="xm">
        <div className="xm-garland" aria-hidden="true" />
        <div className="xm-snow" aria-hidden="true" />
        <div className="xm-body">
          <p className="xm-kicker">★ {t("Joyeux Noël")} ★</p>
          <h2>
            {t("Noël sur le terrain")}
            <span>{t("des cadeaux utiles pour ceux qui aiment être dehors")}</span>
          </h2>
          <div className="xm-offers">
            {best && Number(best.discountPct) ? (
              <div>
                <strong>-{best.discountPct} %</strong>
                <span>
                  {second
                    ? t("pour {n} articles identiques, -{pct} % pour 2", { n: best.qty, pct: second.discountPct })
                    : t("pour {n} articles identiques", { n: best.qty })}
                </span>
              </div>
            ) : null}
            <div>
              <strong>{t("Livraison offerte")}</strong>
              <span>{t("sans minimum d'achat, avec suivi")}</span>
            </div>
            <div>
              <strong>{t("14 jours")}</strong>
              <span>{t("pour échanger un cadeau qui ne va pas")}</span>
            </div>
          </div>
          <Link href="/produits" className="xm-btn">
            {t("Voir les idées cadeaux")}
          </Link>
        </div>
        {gifts.length ? (
          <div className="xm-gifts">
            <div className="xm-ribbon" aria-hidden="true" />
            <Bow />
            {gifts.map((p, i) => (
              <Link key={p.id} href={productPath(p)} className={`xm-gift xm-gift--${i + 1}`}>
                <span className="xm-tag">{t("Idée cadeau")}</span>
                <span className="xm-gift-img">{firstImage(p) ? <Image src={firstImage(p)} alt="" fill sizes="180px" style={{ objectFit: "contain" }} /> : null}</span>
                <span className="xm-gift-name">{p.name}</span>
                <span className="xm-gift-price">{price(p.price)}</span>
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
