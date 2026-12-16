import Link from "@/components/LocaleLink";
import { getSettings } from "@/lib/i18n/data";
import ContentBlocks from "@/components/ContentBlocks";
import { buildFaqJsonLd } from "@/lib/schema";
import { pageMetadata } from "@/lib/metadata";
import { setLang, t, lp } from "@/lib/i18n/server";

export const revalidate = 60;

export async function generateMetadata({ params }) {
  setLang((await params).lang);
  return pageMetadata("/notre-histoire", {
    title: t("Qui sommes-nous : la démarche WildTrail"),
    description: t("WildTrail, boutique française de surplus militaire, chasse et outdoor : comment nous choisissons nos produits, nos guides et nos engagements."),
  });
}

export default async function HistoirePage({ params }) {
  setLang((await params).lang);
  const content = await getSettings("content");
  const faqJsonLd = buildFaqJsonLd(content.histoireBlocks);

  return (
    <main className="container">
      {faqJsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      ) : null}

      <nav className="breadcrumb">
        <Link href="/">{t("Accueil")}</Link>
        <span className="sep">/</span>
        <span className="current">{t("Qui sommes-nous")}</span>
      </nav>

      <h1 className="listing-title">{t("Qui sommes-nous")}</h1>

      <ContentBlocks blocks={content.histoireBlocks} />
    </main>
  );
}
