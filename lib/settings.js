import { doc, getDoc, setDoc } from "firebase/firestore";
import { db, firebaseEnabled } from "./firebase";
import { readShared } from "./sharedReads";
import { contentChanged } from "./contentChanged";
import {
  defaultTheme,
  defaultContent,
  defaultSeo,
  defaultGeneral,
  defaultShopify,
  defaultFilters,
  defaultNavigation,
  defaultLegal,
} from "./defaults";

const DEFAULTS_BY_KEY = {
  theme: defaultTheme,
  themeV2: defaultTheme,
  content: defaultContent,
  seo: defaultSeo,
  general: defaultGeneral,
  shopify: defaultShopify,
  filters: defaultFilters,
  navigation: defaultNavigation,
  legal: defaultLegal,
};

// Aperçu local uniquement (LOCAL_DEMO=1) : textes de démonstration lus dans .local-demo-settings.json.
function localDemoSettings(key) {
  if (process.env.LOCAL_DEMO !== "1") return null;
  try {
    const fs = require("fs");
    const path = require("path");
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), ".local-demo-settings.json"), "utf8"))[key] || null;
  } catch {
    return null;
  }
}

export async function getSettings(key) {
  const demo = localDemoSettings(key);
  if (demo) return { ...(await getSettingsRaw(key)), ...demo };
  return getSettingsRaw(key);
}

async function getSettingsRaw(key) {
  const fallback = DEFAULTS_BY_KEY[key] || {};
  if (!firebaseEnabled) return fallback;
  try {
    // Base saturée (quota du plan gratuit atteint) : réglages par défaut au bout de 6 s plutôt
    // qu'une page ou un paiement bloqués.
    const saved = await readShared(`settings-${key}`, async () => {
      const snap = await Promise.race([
        getDoc(doc(db, "settings", key)),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore indisponible")), 6000)),
      ]);
      return snap.exists() ? snap.data() : null;
    });
    return { ...fallback, ...saved };
  } catch {
    return fallback;
  }
}

export async function saveSettings(key, values) {
  if (!firebaseEnabled) {
    throw new Error("Firebase n'est pas configuré (voir .env.local.example).");
  }
  await setDoc(doc(db, "settings", key), values, { merge: true });
  contentChanged();
}
