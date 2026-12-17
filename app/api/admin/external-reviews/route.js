import { NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/adminAuth";
import { aliexpressIdFromLink, normalizeAliexpressReview, pickBestReviews, scoreReview } from "@/lib/externalReviews";

// Récupère les avis du produit chez le fournisseur (AliExpress) et renvoie les meilleurs.
// Côté serveur parce que le navigateur de l'admin ne peut pas interroger AliExpress (CORS).
// Réservé aux admins connectés. Rien n'est enregistré ici : l'admin valide puis enregistre la fiche.
export const maxDuration = 60;

const PAGES = 4; // par filtre : avis avec photos, puis tous les avis (20 par page)

async function fetchPage(productId, page, filter) {
  const q = new URLSearchParams({
    productId,
    lang: "fr_FR",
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

export async function POST(request) {
  const { idToken, link, productId } = await request.json().catch(() => ({}));
  if (!(await verifyAdmin(idToken))) {
    return NextResponse.json({ error: "Réservé aux administrateurs." }, { status: 401 });
  }
  const aliId = aliexpressIdFromLink(link);
  if (!aliId) {
    return NextResponse.json({ error: "Lien fournisseur absent ou illisible : renseignez d'abord un lien AliExpress dans la rubrique Fournisseur." }, { status: 400 });
  }

  const seen = new Set();
  const all = [];
  try {
    for (const filter of ["image", "all"]) {
      for (let page = 1; page <= PAGES; page++) {
        const data = await fetchPage(aliId, page, filter);
        let fresh = 0;
        for (const raw of data.evaViewList || []) {
          const r = normalizeAliexpressReview(raw);
          const key = r.externalId || `${r.name}|${r.date}|${r.originalText}`;
          if (seen.has(key)) continue;
          seen.add(key);
          all.push(r);
          fresh++;
        }
        if (!fresh || page >= Number(data.totalPage || 0)) break;
      }
    }
  } catch (err) {
    if (!all.length) return NextResponse.json({ error: err.message }, { status: 502 });
  }

  const picked = pickBestReviews(all, productId);
  return NextResponse.json({
    reviews: picked,
    stats: {
      read: all.length,
      eligible: all.filter((r) => scoreReview(r) !== null).length,
      withPhotos: picked.filter((r) => r.photos.length).length,
    },
  });
}
