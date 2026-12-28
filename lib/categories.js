import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
} from "firebase/firestore";
import { db, firebaseEnabled } from "./firebase";
import { defaultCategories } from "./defaults";
import { markDataFailure, readDocs } from "./dataHealth";
import { readShared } from "./sharedReads";
import { contentChanged } from "./contentChanged";

const COL = "categories";

function normalize(id, data) {
  return {
    visible: true,
    inFilters: true,
    showInNav: true,
    parentId: "",
    seo: { metaTitle: "", metaDescription: "" },
    image: { url: "", alt: "" },
    blocks: [],
    ...data,
    id,
  };
}

export async function getCategories() {
  if (!firebaseEnabled) return defaultCategories;
  try {
    const list = await readShared("categories", async () => {
      const snap = await readDocs(query(collection(db, COL), orderBy("order", "asc")));
      return snap.docs.map((d) => normalize(d.id, d.data()));
    });
    // Aperçu local uniquement : affiche aussi les rayons masqués, dans le menu.
    // Aperçu local uniquement (LOCAL_DEMO=1) : nouvelle arborescence surplus / outdoor lue dans
    // .local-demo-categories.json ; les catégories caméras existantes passent sous « Optique & caméras ».
    if (process.env.LOCAL_DEMO === "1") {
      let demo = [];
      try {
        const fs = require("fs");
        const path = require("path");
        demo = JSON.parse(fs.readFileSync(path.join(process.cwd(), ".local-demo-categories.json"), "utf8"));
      } catch {}
      const cams = list
        .filter((c) => /^(caméra de chasse|accessoires pour caméra|vision de nuit)/i.test(c.name || ""))
        .map((c) => ({
          ...c,
          // Le menu ne montre que « Caméras de chasse » et « Jumelles » : les variantes (4G, solaire…)
          // et la vision de nuit passent un niveau en dessous.
          parentId: /^caméra de chasse /i.test(c.name || "")
            ? "cameras-de-chasse"
            : /^vision de nuit/i.test(c.name || "")
              ? "jumelles"
              : "optique-cameras",
          visible: true,
          showInNav: true,
        }));
      const hidden = list
        .filter((c) => !cams.some((k) => k.slug === c.slug))
        .map((c) => ({ ...c, visible: false, showInNav: false }));
      // Contenu SEO affiché sous les produits : .local-demo-category-content/<slug>.json ({ seo, blocks }).
      const withContent = (c) => {
        try {
          const fs = require("fs");
          const path = require("path");
          const extra = JSON.parse(
            fs.readFileSync(path.join(process.cwd(), ".local-demo-category-content", `${c.slug}.json`), "utf8")
          );
          return { ...c, blocks: extra.blocks || c.blocks, seo: { ...(c.seo || {}), ...(extra.seo || {}) } };
        } catch {
          return c;
        }
      };
      return [...demo, ...cams].map(withContent).concat(hidden);
    }
    return list;
  } catch (e) {
    markDataFailure(e);
    return [];
  }
}

/** Une catégorie masquée dans l'admin (« Sur le site » décoché) reste en base, mais disparaît du
 *  site : menu, filtres, accueil, sitemap ; son adresse redirige (voir produits/[categorie]). */
export function isVisible(category) {
  return category?.visible !== false;
}

/** Catégorie proposée dans les filtres de « Nos caméras » (ex : Accessoires décoché). */
export function isInFilters(category) {
  return isVisible(category) && category?.inFilters !== false;
}

/** Catégories affichées sur le site (les masquées sont exclues). L'admin utilise getCategories. */
export async function getSiteCategories() {
  return (await getCategories()).filter(isVisible);
}

export async function getCategoryBySlug(slug) {
  const categories = await getSiteCategories();
  return categories.find((c) => c.slug === slug) || null;
}

// ─── Rayons et sous-catégories ───────────────────────────────────────────────────────────────
// Une catégorie peut avoir un rayon parent (champ `parentId` = slug du parent). Les adresses
// restent à plat (/produits/<slug>) : le parent ne sert qu'au menu, au fil d'Ariane, aux
// filtres et à la page du rayon, qui liste aussi les produits de ses sous-catégories.
// Une catégorie dont le parent est absent ou masqué est traitée comme un rayon.

function bySlug(categories) {
  return new Map(categories.map((c) => [c.slug, c]));
}

function sortByOrder(list) {
  return [...list].sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
}

/** Parent réel d'une catégorie dans la liste donnée (null si c'est un rayon). */
export function parentOf(category, categories) {
  const pid = category?.parentId;
  if (!pid || pid === category.slug) return null;
  return bySlug(categories).get(pid) || null;
}

/** Rayons (catégories sans parent), chacun avec ses sous-catégories dans `children`. */
export function buildCategoryTree(categories) {
  const roots = categories.filter((c) => !parentOf(c, categories));
  return sortByOrder(roots).map((root) => ({
    ...root,
    children: sortByOrder(categories.filter((c) => c.slug !== root.slug && parentOf(c, categories)?.slug === root.slug)),
  }));
}

/** Chaîne des parents, du rayon jusqu'au parent direct (la catégorie elle-même exclue). */
export function categoryAncestors(category, categories) {
  const chain = [];
  const seen = new Set([category?.slug]);
  let current = parentOf(category, categories);
  while (current && !seen.has(current.slug)) {
    chain.unshift(current);
    seen.add(current.slug);
    current = parentOf(current, categories);
  }
  return chain;
}

/** Slugs de toutes les sous-catégories (à tous les niveaux) d'une catégorie. */
export function descendantSlugs(category, categories) {
  const out = [];
  const queue = [category.slug];
  const seen = new Set(queue);
  while (queue.length) {
    const slug = queue.shift();
    for (const c of categories) {
      if (c.parentId === slug && !seen.has(c.slug)) {
        seen.add(c.slug);
        out.push(c.slug);
        queue.push(c.slug);
      }
    }
  }
  return out;
}

/** { slug: [slug, ...sous-catégories] } — sert aux filtres : cocher un rayon inclut ses enfants. */
export function categoryScopes(categories) {
  return Object.fromEntries(categories.map((c) => [c.slug, [c.slug, ...descendantSlugs(c, categories)]]));
}

export async function createCategory(data) {
  if (!firebaseEnabled) throw new Error("Firebase n'est pas configuré.");
  const result = await addDoc(collection(db, COL), data);
  contentChanged();
  return result;
}

export async function updateCategory(id, data) {
  if (!firebaseEnabled) throw new Error("Firebase n'est pas configuré.");
  const result = await setDoc(doc(db, COL, id), data, { merge: true });
  contentChanged();
  return result;
}

export async function deleteCategory(id) {
  if (!firebaseEnabled) throw new Error("Firebase n'est pas configuré.");
  const result = await deleteDoc(doc(db, COL, id));
  contentChanged();
  return result;
}

export async function getCategoryById(id) {
  if (!firebaseEnabled) return defaultCategories.find((c) => c.id === id) || null;
  const snap = await getDoc(doc(db, COL, id));
  return snap.exists() ? normalize(snap.id, snap.data()) : null;
}
