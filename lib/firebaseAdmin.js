// Accès Firestore avec les droits serveur (compte de service) — uniquement depuis les routes API et
// les composants serveur. Sert à écrire les commandes payées : le navigateur ne peut pas le faire.
//
// En ligne : variable d'environnement FIREBASE_SERVICE_ACCOUNT (le contenu JSON de la clé).
// En local : le fichier firebase-service-account.json à la racine (ignoré par git).
import { readFileSync } from "node:fs";
import path from "node:path";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const APP_NAME = "wildtrail-server";

function serviceAccount() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  try {
    return JSON.parse(readFileSync(path.join(process.cwd(), "firebase-service-account.json"), "utf8"));
  } catch {
    throw new Error("Compte de service Firebase absent (variable FIREBASE_SERVICE_ACCOUNT).");
  }
}

function app() {
  return (
    getApps().find((a) => a.name === APP_NAME) || initializeApp({ credential: cert(serviceAccount()) }, APP_NAME)
  );
}

export const adminDb = () => getFirestore(app());
// Pas de firebase-admin/auth ici : ce module ne se charge pas sur Vercel (ERR_REQUIRE_ESM via
// jwks-rsa / jose). Pour vérifier un jeton, voir lib/adminAuth.js.
