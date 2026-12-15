import Link from "next/link";
import { getSettings } from "@/lib/settings";
import ContentBlocks from "@/components/ContentBlocks";
import { buildFaqJsonLd } from "@/lib/schema";
import { pageMetadata } from "@/lib/metadata";

export const revalidate = 60;

export async function generateMetadata() {
  return pageMetadata("/notre-histoire", {
    title: "Qui sommes-nous : la démarche WildTrail",
    description: "WildTrail, boutique française de surplus militaire, chasse et outdoor : comment nous choisissons nos produits, nos guides et nos engagements.",
  });
}

export default async function HistoirePage() {
  const content = await getSettings("content");
  const faqJsonLd = buildFaqJsonLd(content.histoireBlocks);

  return (
    <main className="container">
      {faqJsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      ) : null}

      <nav className="breadcrumb">
        <Link href="/">Accueil</Link>
        <span className="sep">/</span>
        <span className="current">Qui sommes-nous</span>
      </nav>

      <h1 className="listing-title">Qui sommes-nous</h1>

      <ContentBlocks blocks={content.histoireBlocks} />
    </main>
  );
}
