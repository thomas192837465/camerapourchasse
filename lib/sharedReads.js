// Lectures Firestore partagées entre toutes les pages de la vitrine.
//
// Le plan gratuit de Firestore bloque la base après 50 000 lectures par jour (chaque document lu
// compte). Relire tous les produits, articles et catégories pour fabriquer chaque page en consommait
// environ 500 : une centaine de pages suffisaient. Ici, chaque liste est lue au plus une fois par
// heure, puis partagée. Un enregistrement dans l'admin la rafraîchit aussitôt (lib/contentChanged.js).
// Si la base ne répond pas, Next.js continue de servir la dernière copie.
//
// Dans le navigateur (admin), la lecture reste directe. Le paiement ne passe pas par ici : il relit
// les prix en direct (lib/checkoutFallback.js).
import { cache } from "react";
import { unstable_cache } from "next/cache";

export const CONTENT_TAG = "site-content";
const ONE_HOUR = 3600;

// Compressé : le cache refuse les éléments de plus de 2 Mo, et les articles s'en approchent.
function pack(value) {
  return require("node:zlib").gzipSync(JSON.stringify(value)).toString("base64");
}

function unpack(text) {
  return JSON.parse(require("node:zlib").gunzipSync(Buffer.from(text, "base64")).toString("utf8"));
}

const loaders = new Map();
const inFlight = new Map();

// Des pages fabriquées en même temps attendent la même lecture au lieu d'en lancer une chacune.
function loadOnce(key) {
  if (!inFlight.has(key)) {
    const reading = loaders
      .get(key)()
      .then((value) => pack(value ?? null))
      .finally(() => inFlight.delete(key));
    inFlight.set(key, reading);
  }
  return inFlight.get(key);
}

// Une seule décompression par page, même si plusieurs composants demandent la même liste.
const readOnServer = cache(async (key) => {
  const read = unstable_cache(() => loadOnce(key), ["shared-reads-v1", key], {
    tags: [CONTENT_TAG],
    revalidate: ONE_HOUR,
  });
  return unpack(await read());
});

/** `load` doit lever une erreur si la base ne répond pas : une erreur n'est jamais mise en cache. */
export async function readShared(key, load) {
  if (typeof window !== "undefined") return load();
  loaders.set(key, load);
  return readOnServer(key);
}
