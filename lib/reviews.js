// Note moyenne calculée à partir des avis réels — jamais saisie à la main, pour ne jamais
// afficher un chiffre qui ne correspond pas aux avis effectivement publiés.
// average/count : tous les avis affichés. verifiedAverage/verifiedCount : seulement les avis de
// clients WildTrail (hors avis importés du fournisseur, source: "external") — c'est ce décompte qui
// sert aux mentions « avis clients vérifiés » et aux données structurées Google.
export function computeRating(reviews) {
  const valid = (reviews || []).filter((r) => r && r.rating);
  const own = valid.filter((r) => r.source !== "external");
  const avg = (list) =>
    list.length ? Math.round((list.reduce((sum, r) => sum + Number(r.rating), 0) / list.length) * 10) / 10 : 0;
  return { average: avg(valid), count: valid.length, verifiedAverage: avg(own), verifiedCount: own.length };
}
