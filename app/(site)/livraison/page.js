import Link from "next/link";
import { getSettings } from "@/lib/settings";
import ContentBlocks from "@/components/ContentBlocks";
import { buildFaqJsonLd } from "@/lib/schema";
import { pageMetadata } from "@/lib/metadata";

export const revalidate = 60;

export async function generateMetadata() {
  return pageMetadata("/livraison", {
    title: "Livraison",
    description: "Livraison WildTrail : délais, zones desservies, frais, livraison offerte dès 90 € et suivi de votre colis, de la commande à la réception.",
  });
}

export default async function LivraisonPage() {
  const content = await getSettings("content");
  const faqJsonLd = buildFaqJsonLd(content.livraisonBlocks);

  return (
    <main className="container">
      {faqJsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      ) : null}

      <nav className="breadcrumb">
        <Link href="/">Accueil</Link>
        <span className="sep">/</span>
        <span className="current">Livraison</span>
      </nav>

      <h1 className="listing-title">Livraison</h1>

      <ContentBlocks blocks={content.livraisonBlocks} />
    </main>
  );
}
