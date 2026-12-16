import Link from "@/components/LocaleLink";
import { getSettings } from "@/lib/i18n/data";
import ContentBlocks from "@/components/ContentBlocks";
import { buildFaqJsonLd } from "@/lib/schema";
import { pageMetadata } from "@/lib/metadata";
import { setLang, t, lp } from "@/lib/i18n/server";

export const revalidate = 60;

export async function generateMetadata({ params }) {
  setLang((await params).lang);
  return pageMetadata("/livraison", {
    title: t("Livraison"),
    description: t("Livraison WildTrail : délais, zones desservies, frais, livraison offerte et suivi de votre colis, de la commande à la réception."),
  });
}

export default async function LivraisonPage({ params }) {
  setLang((await params).lang);
  const content = await getSettings("content");
  const faqJsonLd = buildFaqJsonLd(content.livraisonBlocks);

  return (
    <main className="container">
      {faqJsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      ) : null}

      <nav className="breadcrumb">
        <Link href="/">{t("Accueil")}</Link>
        <span className="sep">/</span>
        <span className="current">{t("Livraison")}</span>
      </nav>

      <h1 className="listing-title">{t("Livraison")}</h1>

      <ContentBlocks blocks={content.livraisonBlocks} />
    </main>
  );
}
