// Les fonctions de lecture (produits, catégories, articles) renvoient une liste vide ou null quand
// Firestore ne répond pas. Les pages étant gardées en cache, une panne passagère y laisserait une
// fausse 404 ou une page vide, servie ensuite à Google. On note donc l'échec pendant le rendu, et
// la page lève une erreur (assertDataLoaded) : Next.js garde alors la dernière bonne version.
import { cache } from "react";
import { getDocs } from "firebase/firestore";

// Un objet par rendu de page ; hors rendu (API, admin), chaque appel en crée un neuf, sans effet.
const health = cache(() => ({ error: null }));

export function markDataFailure(error) {
  health().error = error || new Error("Lecture Firestore impossible");
}

/** getDocs, en signalant aussi le mode hors ligne : Firestore renvoie alors un résultat vide sans erreur. */
export async function readDocs(q) {
  const snap = await getDocs(q);
  if (snap.metadata?.fromCache) markDataFailure(new Error("Firestore injoignable"));
  return snap;
}

export function assertDataLoaded() {
  const { error } = health();
  if (error) throw new Error("Données indisponibles, page non mise en cache", { cause: error });
}
