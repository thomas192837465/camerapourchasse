// Le pays est saisi librement par le client (« France », « france », « FR »...) : on le ramène à un
// code unique pour pouvoir regrouper les ventes.
const COUNTRIES = {
  FR: ["france", "fr", "fra", "republique francaise", "metropolitan france"],
  BE: ["belgique", "belgium", "be", "belgie", "belgien"],
  CH: ["suisse", "switzerland", "ch", "schweiz", "svizzera"],
  LU: ["luxembourg", "lu", "luxemburg"],
  DE: ["allemagne", "germany", "deutschland", "de"],
  ES: ["espagne", "spain", "espana", "es"],
  IT: ["italie", "italy", "italia", "it"],
  PT: ["portugal", "pt"],
  NL: ["pays-bas", "pays bas", "netherlands", "nederland", "holland", "nl"],
  GB: ["royaume-uni", "royaume uni", "united kingdom", "uk", "gb", "angleterre", "england"],
  IE: ["irlande", "ireland", "ie"],
  AT: ["autriche", "austria", "osterreich", "at"],
  DK: ["danemark", "denmark", "danmark", "dk"],
  SE: ["suede", "sweden", "sverige", "se"],
  PL: ["pologne", "poland", "polska", "pl"],
  CA: ["canada", "ca"],
  MC: ["monaco", "mc"],
};

const LABELS = {
  FR: "France", BE: "Belgique", CH: "Suisse", LU: "Luxembourg", DE: "Allemagne", ES: "Espagne", IT: "Italie",
  PT: "Portugal", NL: "Pays-Bas", GB: "Royaume-Uni", IE: "Irlande", AT: "Autriche", DK: "Danemark", SE: "Suède",
  PL: "Pologne", CA: "Canada", MC: "Monaco",
};

const plain = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** @returns {{ code: string, label: string }} — code vide si le pays n'est pas renseigné. */
export function normalizeCountry(input) {
  const text = plain(input);
  if (!text) return { code: "", label: "Pays inconnu" };
  for (const [code, names] of Object.entries(COUNTRIES)) {
    if (names.includes(text)) return { code, label: LABELS[code] };
  }
  // Pays hors liste : regroupé sous son nom saisi.
  const label = String(input).trim().replace(/^./, (c) => c.toUpperCase());
  return { code: `X:${text}`, label };
}
