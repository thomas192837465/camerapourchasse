import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { db, firebaseEnabled } from "./firebase";
import { defaultProducts } from "./defaults";
import { productCategoryIds } from "./productUrl";
import { getCatalogEntries, getCatalogProductById } from "./catalog";
import { getShopifyProductContent, mergeShopifyProduct } from "./shopifyContent";
import { computeRating } from "./reviews";
import { setSupplierLink } from "./productSupplier";
import { markDataFailure, readDocs } from "./dataHealth";
import { readShared } from "./sharedReads";
import { contentChanged } from "./contentChanged";

const COL = "products";

// Aperçu local uniquement (LOCAL_DEMO=1 dans .env.local) : ajoute les brouillons copiés dans
// .local-demo-products.json, que la base ne laisse pas lire au site public.
function localDemoProducts() {
  if (process.env.LOCAL_DEMO !== "1") return [];
  try {
    const fs = require("fs");
    const path = require("path");
    const list = JSON.parse(fs.readFileSync(path.join(process.cwd(), ".local-demo-products.json"), "utf8"));
    return list.map((p) => ({ ...p, rating: computeRating(p.reviews || []) }));
  } catch {
    return [];
  }
}

/** Tous les produits du catalogue (catégorie assignée) au format "produit" du site. */
async function getCatalogMergedProducts() {
  if (!firebaseEnabled) return [];
  try {
    const entries = await getCatalogEntries();
    return entries.map((e) => mergeShopifyProduct(e.node, e.content)).filter(Boolean);
  } catch (e) {
    markDataFailure(e);
    return [];
  }
}

// Données d'achat (prix fournisseur, lien fournisseur) : jamais envoyées aux pages publiques.
// Sans ce filtre, elles partaient dans le code source de chaque fiche produit.
function publicOnly(p) {
  if (!p) return p;
  // eslint-disable-next-line no-unused-vars
  const { costPrice, supplierLink, ...rest } = p;
  return rest;
}

function toPlain(value) {
  if (value && typeof value.toDate === "function") return value.toDate().toISOString();
  return value;
}

function normalize(id, data) {
  const plain = { id, reviews: [], blocks: [] };
  for (const [key, value] of Object.entries(data)) {
    plain[key] = toPlain(value);
  }
  plain.rating = computeRating(plain.reviews);
  return plain;
}

/** Produits publiés de la base, tels quels (liste partagée entre les pages). */
function readPublishedProducts() {
  return readShared("products", async () => {
    const snap = await readDocs(query(collection(db, COL), where("status", "==", "published")));
    // Sans les données d'achat : elles n'ont rien à faire dans le cache de la vitrine.
    return snap.docs.map((d) => publicOnly(normalize(d.id, d.data())));
  });
}

/** Récupère tous les produits publiés (pour la vitrine), avec filtres appliqués côté client. */
export async function getPublishedProducts(filters = {}) {
  let products;
  if (!firebaseEnabled) {
    products = defaultProducts;
  } else {
    try {
      products = await readPublishedProducts();
    } catch (e) {
      markDataFailure(e);
      products = [];
    }
  }

  // Aperçu local : la version du fichier de démo remplace celle de la base (même identifiant),
  // sinon chaque produit publié apparaissait deux fois.
  const demo = localDemoProducts();
  const demoIds = new Set(demo.map((p) => p.id));
  products = [...products.filter((p) => !demoIds.has(p.id)), ...demo, ...(await getCatalogMergedProducts())].map(publicOnly);

  const { categoryId, categoryIds, search, minPrice, maxPrice, isBestSeller, tags, excludePromo } = filters;
  const wantedCategories = categoryIds && categoryIds.length ? categoryIds : categoryId ? [categoryId] : null;

  return products
    .filter((p) => {
      if (search) {
        const needle = search.toLowerCase();
        if (!p.name.toLowerCase().includes(needle)) return false;
      }
      // Un produit "en promotion" reste visible même si le filtre catégorie/prix/tags actif
      // l'exclurait normalement — seule une recherche texte explicite le filtre encore. Les
      // pages dédiées à UNE catégorie (/produits/{categorie}) passent excludePromo pour garder
      // un contenu réellement propre à cette catégorie ; seul /produits ("toutes") l'inclut.
      if (p.isPromo && !excludePromo) return true;
      if (wantedCategories && !productCategoryIds(p).some((c) => wantedCategories.includes(c))) return false;
      if (typeof isBestSeller === "boolean" && Boolean(p.isBestSeller) !== isBestSeller) return false;
      if (typeof minPrice === "number" && p.price < minPrice) return false;
      if (typeof maxPrice === "number" && p.price > maxPrice) return false;
      if (tags && tags.length) {
        const haystack = [p.name, p.description, ...(p.features || [])].join(" ").toLowerCase();
        if (!tags.every((tag) => haystack.includes(tag.toLowerCase()))) return false;
      }
      return true;
    })
    .sort((a, b) => (b.isPromo ? 1 : 0) - (a.isPromo ? 1 : 0));
}

export async function getProductBySlug(slug) {
  const demo = localDemoProducts().find((p) => p.slug === slug);
  if (demo) return publicOnly(demo);
  if (!firebaseEnabled) {
    return defaultProducts.find((p) => p.slug === slug) || null;
  }
  try {
    const found = (await readPublishedProducts()).find((p) => p.slug === slug);
    if (found) return found;
  } catch (e) {
    markDataFailure(e);
    // on tente le catalogue ci-dessous avant d'abandonner
  }

  try {
    const entries = await getCatalogEntries();
    // Dans l'ordre : identifiant d'origine (les anciennes adresses héritées de Shopify), adresse
    // choisie dans l'admin, puis anciens slugs. La page appelante redirige vers l'adresse actuelle.
    const matches = [
      (e) => e.node.handle === slug,
      (e) => e.content.customSlug === slug,
      (e) => e.content.formerSlugs?.includes(slug),
    ];
    for (const match of matches) {
      const entry = entries.find(match);
      const merged = entry && mergeShopifyProduct(entry.node, entry.content);
      if (merged) return publicOnly(merged);
    }
  } catch (e) {
    markDataFailure(e);
  }

  return null;
}

export async function getProductById(id) {
  if (!firebaseEnabled) return defaultProducts.find((p) => p.id === id) || null;
  const snap = await getDoc(doc(db, COL, id));
  if (snap.exists()) return normalize(snap.id, snap.data());

  try {
    const sp = await getCatalogProductById(id);
    if (sp) {
      const merged = mergeShopifyProduct(sp, await getShopifyProductContent(id));
      if (merged) return merged;
    }
  } catch {
    // ignore
  }

  return null;
}

/** Tous les produits (y compris brouillons) pour l'admin. */
export async function getAllProductsAdmin() {
  if (!firebaseEnabled) return defaultProducts;
  const snap = await getDocs(query(collection(db, COL), orderBy("updatedAt", "desc")));
  return snap.docs.map((d) => normalize(d.id, d.data()));
}

export async function getRelatedProducts(categoryId, excludeId, max = 4) {
  const all = await getPublishedProducts({ categoryId, excludePromo: true });
  return all.filter((p) => p.id !== excludeId).slice(0, max);
}

/**
 * Résout le pack croisé d'un produit (voir mergeShopifyProduct) en récupérant le produit bundlé
 * (ex : une carte SD vendue comme produit Shopify séparé) avec TOUTES ses variantes — le client
 * choisit lui-même la capacité sur la fiche produit, la variante réglée dans l'admin n'étant que
 * la présélection par défaut. Renvoie null si le pack n'est pas activé ou si le produit lié est
 * introuvable (retiré du catalogue) — la fiche affiche alors juste la caméra seule.
 */
export async function getBundledVariant(pack) {
  if (!pack?.enabled || !pack.bundledProductId) return null;

  // Le pack est un bonus sur la fiche, pas une donnée critique : une erreur ici (produit
  // supprimé, Firestore momentanément inaccessible...) ne doit jamais faire planter
  // toute la page produit — elle affiche simplement la caméra seule.
  //
  // Volontairement PAS getProductById() ici : celle-ci lit d'abord la collection Firestore
  // "products", qui ne contient que les produits "site" natifs. Pour un produit Shopify (notre
  // cas), le document n'y existe jamais — et la règle de sécurité de cette collection
  // ("resource.data.status == 'published'") lève une erreur sur un document inexistant, que
  // Firestore renvoie comme "permission-denied" au lieu d'un simple "introuvable". On va donc
  // directement chercher le produit dans le catalogue et son contenu associé.
  try {
    const entry = (await getCatalogEntries()).find((e) => e.docId === pack.bundledProductId);
    if (!entry) return null;
    const bundledProduct = mergeShopifyProduct(entry.node, entry.content);
    if (!bundledProduct) return null;

    const rawVariants = bundledProduct.variants?.length
      ? bundledProduct.variants
      : [
          {
            id: bundledProduct.shopifyVariantId,
            title: bundledProduct.name,
            price: bundledProduct.price,
            compareAtPrice: bundledProduct.compareAtPrice || 0,
            availableForSale: bundledProduct.stock > 0,
          },
        ];

    const variants = rawVariants
      .filter((v) => v.id && typeof v.price === "number")
      .map((v) => ({
        id: v.id,
        label: v.title && v.title !== "Default Title" ? v.title : bundledProduct.name,
        price: v.price,
        compareAtPrice: v.compareAtPrice || 0,
        availableForSale: v.availableForSale,
      }));
    if (!variants.length) return null;

    const preferred = pack.bundledVariantId && variants.find((v) => v.id === pack.bundledVariantId);
    const defaultVariantId =
      (preferred || variants.find((v) => v.availableForSale) || variants[0])?.id || null;

    return {
      productId: bundledProduct.id,
      name: bundledProduct.name,
      image: bundledProduct.images?.find((img) => img.type !== "video")?.url || "",
      variants,
      defaultVariantId,
    };
  } catch (err) {
    console.error("getBundledVariant a échoué, affichage de la caméra seule :", err);
    return null;
  }
}

/** Produits choisis à la main (ex : recommandations dans un article de blog), dans l'ordre donné. */
export async function getProductsBySlugs(slugs) {
  if (!slugs || !slugs.length) return [];
  const all = await getPublishedProducts();
  const bySlug = new Map(all.map((p) => [p.slug, p]));
  return slugs.map((s) => bySlug.get(s)).filter(Boolean);
}

export async function createProduct(data) {
  if (!firebaseEnabled) throw new Error("Firebase n'est pas configuré.");
  const now = serverTimestamp();
  // eslint-disable-next-line no-unused-vars
  const { supplierLink, id: _id, ...rest } = data;
  const ref = await addDoc(collection(db, COL), { ...rest, createdAt: now, updatedAt: now });
  if (supplierLink) await setSupplierLink(ref.id, supplierLink);
  contentChanged();
  return ref;
}

export async function updateProduct(id, data) {
  if (!firebaseEnabled) throw new Error("Firebase n'est pas configuré.");
  const { supplierLink, ...rest } = data;
  // Le lien fournisseur part dans productSupplier (lecture admin uniquement) AVANT d'être retiré de
  // la fiche : si l'écriture privée échoue, l'ancienne valeur n'est pas perdue.
  if (typeof supplierLink === "string") await setSupplierLink(id, supplierLink);
  await setDoc(
    doc(db, COL, id),
    { ...rest, ...(typeof supplierLink === "string" ? { supplierLink: deleteField() } : {}), updatedAt: serverTimestamp() },
    { merge: true }
  );
  contentChanged();
}

export async function deleteProduct(product) {
  if (!firebaseEnabled) throw new Error("Firebase n'est pas configuré.");
  // Les photos restent sur Cloudinary (suppression à faire manuellement si besoin, voir README).
  const result = await deleteDoc(doc(db, COL, product.id));
  contentChanged();
  return result;
}

/** Version "pendant la frappe" de slugify : garde le tiret final, sinon il disparaît à chaque
 * touche et on ne peut plus taper "mon-slug" lettre par lettre. Le nettoyage complet se fait
 * en quittant le champ (onBlur → slugify). */
export function slugifyTyping(text) {
  return text
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "");
}

export function slugify(text) {
  return text
    .toString()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}
