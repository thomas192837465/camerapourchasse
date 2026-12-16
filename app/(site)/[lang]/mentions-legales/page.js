import { getSettings } from "@/lib/i18n/data";
import { pageMetadata } from "@/lib/metadata";
import LegalField from "@/components/LegalField";
import { setLang, t, lp } from "@/lib/i18n/server";
import { rich } from "@/lib/i18n/rich";

// Sans ça, Next.js peut figer cette page au moment du build sur Vercel : une mise à jour des
// coordonnées légales depuis l'admin n'apparaîtrait qu'après un nouveau déploiement.
export const revalidate = 60;

export async function generateMetadata({ params }) {
  setLang((await params).lang);
  return pageMetadata("/mentions-legales", {
    title: t("Mentions légales"),
    description: t("Mentions légales de WildTrail : éditeur du site, hébergeur, propriété intellectuelle, données personnelles et cookies."),
  });
}

export default async function MentionsLegalesPage({ params }) {
  setLang((await params).lang);
  const legal = await getSettings("legal");

  return (
    <main className="container">
      <h1 className="page-title">{t("Mentions légales")}</h1>
      <div className="legal-content">
        <section>
          <h2>{t("Éditeur du site")}</h2>
          <p>
            {rich(t("Le présent site est édité par <0/><1/><2/><3/>."), [
              <LegalField key="a" value={legal.companyName} placeholder="nom / raison sociale" />,
              legal.legalForm ? `, ${legal.legalForm}` : "",
              legal.siret ? (
                <>
                  {", "}
                  {rich(t("immatriculé(e) sous le numéro SIRET <0/>"), [<LegalField key="s" value={legal.siret} placeholder="SIRET" />])}
                </>
              ) : null,
              legal.rcs ? ` (${legal.rcs})` : "",
            ])}
          </p>
          <p>
            {rich(t("Siège social : <0/>"), [<LegalField key="a" value={legal.address} placeholder="adresse du siège" />])}
            <br />
            {rich(t("E-mail : <0/>"), [<LegalField key="b" value={legal.email} placeholder="e-mail de contact" />])}
            {legal.phone ? (
              <>
                <br />
                {t("Téléphone : {phone}", { phone: legal.phone })}
              </>
            ) : null}
          </p>
          <p>
            {rich(t("Directeur de la publication : <0/>"), [
              <LegalField key="a" value={legal.publicationDirector || legal.companyName} placeholder="directeur de la publication" />,
            ])}
          </p>
        </section>

        <section>
          <h2>{t("Hébergement")}</h2>
          <p>
            {rich(t("Ce site est hébergé par <0/><1/>."), [
              <LegalField key="a" value={legal.hostName} placeholder="nom de l'hébergeur" />,
              legal.hostAddress ? `, ${t(legal.hostAddress)}` : "",
            ])}
          </p>
        </section>

        <section>
          <h2>{t("Propriété intellectuelle")}</h2>
          <p>
            {t("L'ensemble du contenu de ce site (textes, images, logos, structure) est protégé par le droit de la propriété intellectuelle. Toute reproduction ou représentation, totale ou partielle, sans autorisation préalable, est interdite et constituerait une contrefaçon sanctionnée par le Code de la propriété intellectuelle.")}
          </p>
        </section>

        <section>
          <h2>{t("Données personnelles")}</h2>
          <p>
            {rich(
              t("Les informations collectées via ce site (formulaire de commande, création de compte) sont nécessaires au traitement de votre commande et ne sont ni vendues ni transmises à des tiers en dehors de ce qui est strictement nécessaire à la livraison et au paiement. Conformément au Règlement Général sur la Protection des Données (RGPD) et à la loi « Informatique et Libertés », vous disposez d'un droit d'accès, de rectification, d'effacement et d'opposition sur vos données, exerçable en écrivant à <0/>."),
              [<LegalField key="a" value={legal.email} placeholder="e-mail de contact" />]
            )}
          </p>
        </section>

        {legal.mentionsExtra ? (
          <section>
            <p style={{ whiteSpace: "pre-wrap" }}>{t(legal.mentionsExtra)}</p>
          </section>
        ) : null}
      </div>
    </main>
  );
}
