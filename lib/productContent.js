// Contenu éditorial d'une fiche produit (usages, conseils, FAQ, compléments, type de guide des
// tailles). En production : champ `content` du document produit dans Firestore (envoyé par
// scripts/publier-wildtrail.mjs). Aperçu local (LOCAL_DEMO=1) : .local-demo-product-content/<slug>.json
// est prioritaire, pour pouvoir retoucher un texte sans toucher à la base.
export function getProductContent(product) {
  if (!product) return null;
  if (process.env.LOCAL_DEMO === "1" && product.slug) {
    try {
      const fs = require("fs");
      const path = require("path");
      return JSON.parse(fs.readFileSync(path.join(process.cwd(), ".local-demo-product-content", `${product.slug}.json`), "utf8"));
    } catch {
      // pas de fichier local : on retombe sur le champ en base
    }
  }
  return product.content && typeof product.content === "object" ? product.content : null;
}
