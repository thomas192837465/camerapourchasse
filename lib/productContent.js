// Contenu éditorial d'une fiche produit (usages, conseils, FAQ, compléments, type de guide des
// tailles). Aperçu local uniquement (LOCAL_DEMO=1) : lu dans .local-demo-product-content/<slug>.json.
// À reporter dans Firestore (champ du produit) avant toute mise en ligne.
export function getProductContent(slug) {
  if (process.env.LOCAL_DEMO !== "1" || !slug) return null;
  try {
    const fs = require("fs");
    const path = require("path");
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), ".local-demo-product-content", `${slug}.json`), "utf8"));
  } catch {
    return null;
  }
}
