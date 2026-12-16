// Aiguillage des langues (16/12/2026).
//  - /de/produkte/taktische-weste  → page interne /de/produits/gilet-tactique-molle (réécriture)
//  - /rangers… (sans préfixe)      → français, page interne /fr/…  (réécriture, l'adresse ne change pas)
//  - /fr/…                          → redirection vers l'adresse sans préfixe (pas de doublon)
//  - /de/produits/gilet-tactique-molle (segment ou slug pas traduit) → redirection vers l'adresse traduite
//  - /de/blog…                      → le blog n'est qu'en français : redirection vers /blog…
// Aucune redirection automatique selon la langue du navigateur : Google doit pouvoir explorer
// chaque version, et le visiteur choisit sa langue dans le sélecteur.
import { NextResponse } from "next/server";
import { DEFAULT_LANG, OTHER_LANGS, FR_ONLY_SEGMENTS, localizePath, unlocalizeParts } from "./lib/i18n/config";

export function proxy(request) {
  const url = request.nextUrl;
  const parts = url.pathname.split("/").filter(Boolean);
  const first = parts[0];

  if (first === DEFAULT_LANG) {
    const to = url.clone();
    to.pathname = "/" + parts.slice(1).join("/");
    return NextResponse.redirect(to, 308);
  }

  if (OTHER_LANGS.includes(first)) {
    const lang = first;
    const rest = parts.slice(1);
    if (rest[0] && FR_ONLY_SEGMENTS.has(rest[0])) {
      const to = url.clone();
      to.pathname = "/" + rest.join("/");
      return NextResponse.redirect(to, 308);
    }
    const frParts = unlocalizeParts(lang, rest);
    const frPath = "/" + frParts.join("/");
    const canonical = localizePath(lang, frPath).replace(/\/$/, "") || `/${lang}`;
    const current = url.pathname.replace(/\/$/, "") || "/";
    if (canonical !== current) {
      const to = url.clone();
      to.pathname = canonical;
      return NextResponse.redirect(to, 308);
    }
    const to = url.clone();
    to.pathname = `/${lang}${frParts.length ? "/" + frParts.join("/") : ""}`;
    return NextResponse.rewrite(to);
  }

  const to = url.clone();
  to.pathname = `/${DEFAULT_LANG}${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.rewrite(to);
}

export const config = {
  // Ni l'admin, ni l'API, ni les fichiers (photos, favicon, sitemap.xml, robots.txt, flux Google).
  matcher: ["/((?!_next|api|admin|feeds|demo-photos|.*\\..*).*)"],
};
