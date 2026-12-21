// Rapprochement d'un article d'une commande AliExpress avec un produit vendu sur WildTrail.
// Les deux boutiques n'ont pas d'identifiant commun : on compare les noms, mot par mot.

const STOP = new Set([
  "de", "du", "des", "la", "le", "les", "et", "pour", "avec", "sans", "en", "au", "aux", "un", "une", "sur", "par",
  "wildtrail", "nouveau", "nouvelle", "original", "originale", "qualite", "haute", "mode", "style", "lot", "piece", "pcs",
  "2024", "2025", "2026", "for", "with", "and", "the", "new",
]);

const plain = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/wi-fi/g, "wifi")
    .replace(/micro\s?sd/g, "microsd")
    .replace(/trail cam(era)?|hunting cam(era)?/g, "camera chasse");

export const itemTokens = (text) =>
  new Set(
    plain(text)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 1 && !STOP.has(w))
      // Les pluriels et formes proches comptent pour le même mot.
      .map((w) => w.replace(/s$/, ""))
  );

const MEMORY = /\b(carte|sd|microsd|tf|memoire|memory|sandisk)\b/;
const CAMERA = /\b(camera|cameras|piege|chasse)\b/;
export const kind = (text) => {
  const t = plain(text);
  return MEMORY.test(t) && !CAMERA.test(t) ? "memory" : CAMERA.test(t) ? "camera" : "other";
};

/** 0 à 1 : part des mots du nom le plus court retrouvés dans l'autre. 0 si ce ne sont pas des produits de même type. */
export function titleScore(a, b) {
  if (kind(a) !== kind(b)) return 0;
  const A = itemTokens(a);
  const B = itemTokens(b);
  if (!A.size || !B.size) return 0;
  const shared = [...A].filter((w) => B.has(w)).length;
  return shared / Math.min(A.size, B.size);
}

export const MIN_SCORE = 0.5;
export const MIN_GAP = 0.15;

/** Clé stable d'un article AliExpress : son numéro d'article s'il est connu, sinon son titre. */
export const itemKey = (item) => (item.itemId ? String(item.itemId) : `t:${[...itemTokens(item.title)].sort().join("-").slice(0, 120)}`);

/**
 * Associe un article AliExpress à une ligne de vente.
 * @param candidates lignes encore libres : [{ index, name, productId }]
 * @param map        mémoire des choix : { [clé d'article]: productId }
 * @returns index de la ligne, ou -1 si incertain
 */
export function matchItem(item, candidates, map = {}) {
  const remembered = map[itemKey(item)];
  if (remembered) {
    const hit = candidates.find((c) => String(c.productId) === String(remembered));
    if (hit) return hit.index;
  }
  const scored = candidates
    .map((c) => ({ index: c.index, score: titleScore(item.title, c.name) }))
    .sort((x, y) => y.score - x.score);
  const [best, next] = scored;
  if (best && best.score >= MIN_SCORE && (!next || best.score - next.score >= MIN_GAP)) return best.index;
  return -1;
}

/**
 * Associe tous les articles AliExpress d'une vente à ses lignes.
 * 1. mémoire des choix, 2. noms très proches, 3. élimination : s'il ne reste qu'un article d'un type
 *    (carte mémoire, caméra...) et qu'une seule ligne libre du même type, ils vont ensemble.
 * @returns tableau parallèle à `items` : index de la ligne, ou -1
 */
export function matchAll(items, lines, map = {}) {
  const candidates = lines.map((l, index) => ({ index, name: l.name, productId: l.productId }));
  const result = items.map((item) => matchItem(item, candidates, map));
  const used = new Set(result.filter((i) => i >= 0));
  const free = candidates.filter((c) => !used.has(c.index));
  for (const k of ["memory", "camera", "other"]) {
    const loose = result.map((r, i) => (r < 0 && kind(items[i].title) === k ? i : -1)).filter((i) => i >= 0);
    const open = free.filter((c) => kind(c.name) === k);
    if (loose.length === 1 && open.length === 1) result[loose[0]] = open[0].index;
  }
  return result;
}
