import { NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/adminAuth";
import { aliexpressIdFromLink, normalizeAliexpressReview, pickBestReviews, scoreReview } from "@/lib/externalReviews";

// Récupère les avis du produit chez le fournisseur (AliExpress) et renvoie les meilleurs, avec leur
// texte traduit dans les langues du site. Côté serveur parce que le navigateur de l'admin ne peut
// pas interroger AliExpress (CORS). Réservé aux admins connectés. Rien n'est enregistré ici.
//
// Deux usages :
//   { link, productId }         → sélection des meilleurs avis + traductions ;
//   { link, translateIds: [] }  → traductions seules d'avis déjà importés (avis importés avant les traductions).
export const maxDuration = 60;

const PAGES = 4; // par filtre : avis avec photos, puis tous les avis (20 par page)
const FILTERS = ["image", "all"];
// Langues du site traduites par AliExpress. Le danois n'existe pas chez AliExpress (il renvoie
// l'anglais) : la fiche danoise affiche donc la traduction anglaise.
const AE_LANGS = { en: "en_US", de: "de_DE", es: "es_ES", it: "it_IT", pt: "pt_PT" };

async function fetchPage(productId, page, filter, lang = "fr_FR") {
  const q = new URLSearchParams({
    productId,
    lang,
    country: "FR",
    page: String(page),
    pageSize: "20",
    filter,
    sort: "complex_default",
  });
  const res = await fetch(`https://feedback.aliexpress.com/pc/searchEvaluation.do?${q}`, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
      Accept: "application/json",
      "Accept-Language": "fr-FR,fr;q=0.9",
    },
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.data) throw new Error("AliExpress a refusé la demande. Réessayez dans quelques minutes.");
  return json.data;
}

/** Lit les avis en français ; `where` retient la page de chaque avis (pour aller y chercher les traductions). */
async function readReviews(aliId, stopWhen = () => false) {
  const seen = new Set();
  const all = [];
  const where = {};
  try {
    for (const filter of FILTERS) {
      for (let page = 1; page <= PAGES; page++) {
        const data = await fetchPage(aliId, page, filter);
        let fresh = 0;
        for (const raw of data.evaViewList || []) {
          const r = normalizeAliexpressReview(raw);
          const key = r.externalId || `${r.name}|${r.date}|${r.originalText}`;
          if (seen.has(key)) continue;
          seen.add(key);
          all.push(r);
          where[r.externalId] = { filter, page };
          fresh++;
        }
        if (stopWhen(where) || !fresh || page >= Number(data.totalPage || 0)) break;
      }
      if (stopWhen(where)) break;
    }
  } catch (err) {
    if (!all.length) throw err;
  }
  return { all, where };
}

/** { externalId: { en, de, es, it, pt, da } } pour les avis demandés. */
async function translations(aliId, ids, where) {
  const pages = [...new Set(ids.map((id) => where[id]).filter(Boolean).map((w) => `${w.filter}|${w.page}`))];
  const out = Object.fromEntries(ids.map((id) => [id, {}]));
  await Promise.all(
    Object.entries(AE_LANGS).map(async ([lang, aeLang]) => {
      for (const key of pages) {
        const [filter, page] = key.split("|");
        const data = await fetchPage(aliId, Number(page), filter, aeLang).catch(() => null);
        for (const raw of data?.evaViewList || []) {
          const r = normalizeAliexpressReview(raw);
          if (out[r.externalId] && r.text) out[r.externalId][lang] = r.text;
        }
      }
    })
  );
  for (const t of Object.values(out)) if (t.en) t.da = t.en;
  return out;
}

export async function POST(request) {
  const { idToken, link, productId, translateIds } = await request.json().catch(() => ({}));
  if (!(await verifyAdmin(idToken))) {
    return NextResponse.json({ error: "Réservé aux administrateurs." }, { status: 401 });
  }
  const aliId = aliexpressIdFromLink(link);
  if (!aliId) {
    return NextResponse.json({ error: "Lien fournisseur absent ou illisible : renseignez d'abord un lien AliExpress dans la rubrique Fournisseur." }, { status: 400 });
  }

  try {
    if (Array.isArray(translateIds)) {
      const wanted = translateIds.map(String);
      const { where } = await readReviews(aliId, (w) => wanted.every((id) => w[id]));
      return NextResponse.json({ translations: await translations(aliId, wanted, where) });
    }

    const { all, where } = await readReviews(aliId);
    const picked = pickBestReviews(all, productId);
    const tr = await translations(aliId, picked.map((r) => r.externalId), where);
    return NextResponse.json({
      reviews: picked.map((r) => ({ ...r, translations: tr[r.externalId] || {} })),
      stats: {
        read: all.length,
        eligible: all.filter((r) => scoreReview(r) !== null).length,
        withPhotos: picked.filter((r) => r.photos.length).length,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 502 });
  }
}
