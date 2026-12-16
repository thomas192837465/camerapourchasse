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
  return pageMetadata("/cgv", {
    title: t("Conditions Générales de Vente"),
    description: t("Conditions générales de vente de WildTrail : commande, prix, paiement sécurisé, livraison, droit de rétractation, retours et garanties."),
  });
}

export default async function CgvPage({ params }) {
  setLang((await params).lang);
  const legal = await getSettings("legal");
  const returnAddress = legal.returnAddress || legal.address;

  const strong = (c) => <strong>{c}</strong>;

  return (
    <main className="container">
      <h1 className="page-title">{t("Conditions Générales de Vente")}</h1>
      <div className="legal-content">
        <section>
          <h2>{t("Article 1 — Objet et champ d'application")}</h2>
          <p>
            {rich(
              t("Les présentes Conditions Générales de Vente (CGV) régissent les ventes réalisées sur ce site par <0/><1/>, dont le siège est situé <2/>. Toute commande passée sur le site implique l'acceptation sans réserve des présentes CGV par le client."),
              [
                <LegalField key="a" value={legal.companyName} placeholder="nom / raison sociale" />,
                legal.siret ? (
                  <>
                    {" "}
                    (SIRET <LegalField value={legal.siret} placeholder="SIRET" />)
                  </>
                ) : null,
                <LegalField key="c" value={legal.address} placeholder="adresse du siège" />,
              ]
            )}
          </p>
        </section>

        <section>
          <h2>{t("Article 2 — Produits et prix")}</h2>
          <p>
            {t("Les produits proposés sont ceux figurant sur le site au jour de la consultation, dans la limite des stocks disponibles. Les prix sont indiqués en euros, toutes taxes comprises (TTC). Le vendeur se réserve le droit de modifier ses prix à tout moment, étant entendu que le prix applicable est celui affiché au moment de la commande.")}
          </p>
        </section>

        <section>
          <h2>{t("Article 3 — Commande")}</h2>
          <p>
            {t("Le client sélectionne les produits souhaités, les ajoute à son panier puis valide sa commande en renseignant ses coordonnées de livraison. Un récapitulatif de la commande (produits, quantités, prix, frais de livraison) est présenté avant validation définitive.")}
          </p>
        </section>

        <section>
          <h2>{t("Article 4 — Paiement")}</h2>
          <p>
            {t("Le règlement des commandes s'effectue comptant en ligne au moment de la validation de la commande par carte bancaire (Visa, Mastercard, American Express) via notre plateforme de paiement sécurisée (protocole de chiffrement SSL/TLS). La commande n'est définitive qu'après confirmation de l'autorisation de paiement par l'organisme bancaire.")}
          </p>
        </section>

        <section>
          <h2>{t("Article 5 — Livraison")}</h2>
          <p>
            {rich(
              t("Les commandes sont expédiées depuis notre entrepôt en France. En France métropolitaine, la livraison est gratuite et le colis est livré sous <0>4 à 5 jours ouvrés</0> après validation de la commande via Colissimo avec numéro de suivi. En cas de retard important, le client en est informé dans les meilleurs délais."),
              [strong]
            )}
          </p>
        </section>

        <section>
          <h2>{t("Article 6 — Droit de rétractation et retours")}</h2>
          <p>
            {rich(
              t("Conformément aux articles L221-18 et suivants du Code de la consommation, le client dispose d'un délai de <0>14 jours</0> à compter de la réception du produit pour exercer son droit de rétractation, sans avoir à justifier de motif ni à payer de pénalité, à l'exception des frais de retour qui restent à sa charge (dépôt du colis auprès du transporteur de son choix). Les produits retournés doivent être neufs, complets et dans leur emballage d'origine."),
              [strong]
            )}
          </p>
          <p>
            {rich(
              t("Pour exercer ce droit, le client notifie sa décision par écrit à <0/> puis retourne le produit, dans son état d'origine, à l'adresse suivante : <1/>. Le remboursement intégral intervient dans un délai de <2>5 jours ouvrés</2> suivant la réception et la vérification du produit retourné."),
              [
                <LegalField key="a" value={legal.email} placeholder="e-mail de contact" />,
                <LegalField key="b" value={returnAddress} placeholder="adresse de retour" />,
                strong,
              ]
            )}
          </p>
        </section>

        <section>
          <h2>{t("Article 7 — Garanties légales et garantie commerciale")}</h2>
          <p>
            {rich(
              t("Tout produit vendu bénéficie de la garantie légale de conformité (articles L217-3 et suivants du Code de la consommation) et de la garantie légale contre les vices cachés (articles 1641 et suivants du Code civil) pendant <0>2 ans (24 mois)</0> suivant la délivrance du bien. Le service après-vente est basé en France."),
              [strong]
            )}
          </p>
        </section>

        <section>
          <h2>{t("Article 8 — Responsabilité")}</h2>
          <p>
            {t("Le vendeur ne saurait être tenu responsable de l'inexécution du contrat en cas de force majeure, de perturbation ou grève des services postaux ou de transport, ou en cas de faute du client.")}
          </p>
        </section>

        <section>
          <h2>{t("Article 9 — Médiation et litiges")}</h2>
          <p>
            {rich(
              t("En cas de litige, le client est invité à contacter en priorité le vendeur à <0/> afin de rechercher une solution amiable. À défaut d'accord, conformément à l'article L616-1 du Code de la consommation, le client peut recourir gratuitement à un service de médiation de la consommation, dont les coordonnées lui seront communiquées sur demande. Les présentes CGV sont soumises au droit français."),
              [<LegalField key="a" value={legal.email} placeholder="e-mail de contact" />]
            )}
          </p>
        </section>

        {legal.cgvExtra ? (
          <section>
            <p style={{ whiteSpace: "pre-wrap" }}>{legal.cgvExtra}</p>
          </section>
        ) : null}
      </div>
    </main>
  );
}