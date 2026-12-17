import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc } from "firebase/firestore";
import { db, firebaseEnabled } from "./firebase";

// Lien fournisseur d'un produit (ex : AliExpress), rangé à part dans productSupplier/{productId}.
// Les règles Firestore réservent cette collection à l'admin : un produit publié est lisible par
// tout le monde dans la base, le lien fournisseur ne doit donc jamais être écrit dans "products".
const COL = "productSupplier";

/** Lien fournisseur d'un produit ("" s'il n'y en a pas). `legacy` : ancienne valeur restée sur la fiche. */
export async function getSupplierLink(productId, legacy = "") {
  if (!firebaseEnabled || !productId) return legacy || "";
  const snap = await getDoc(doc(db, COL, productId));
  return (snap.exists() && snap.data().supplierLink) || legacy || "";
}

/** Tous les liens fournisseurs, par identifiant de produit. */
export async function getAllSupplierLinks() {
  if (!firebaseEnabled) return {};
  const snap = await getDocs(collection(db, COL));
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.data().supplierLink || ""]));
}

export async function setSupplierLink(productId, supplierLink) {
  if (!firebaseEnabled) throw new Error("Firebase n'est pas configuré.");
  return setDoc(
    doc(db, COL, productId),
    { supplierLink: (supplierLink || "").trim(), updatedAt: serverTimestamp() },
    { merge: true }
  );
}

/** Lien AliExpress déduit d'un identifiant de brouillon importé ("ali-1005…"), sinon "". */
export function aliexpressLinkFromId(productId) {
  const m = /^ali-(\d{6,})$/.exec(productId || "");
  return m ? `https://fr.aliexpress.com/item/${m[1]}.html` : "";
}
