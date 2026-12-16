"use client";
// Sélecteur de langue : renvoie vers la même page dans l'autre langue (adresse traduite).
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLang, useT } from "@/lib/i18n/client";
import { LANGS, LANG_INFO, OTHER_LANGS, DEFAULT_LANG, localizePath, unlocalizeParts } from "@/lib/i18n/config";

/** Adresse française d'une adresse publique (avec ou sans préfixe de langue). */
function frPathOf(pathname) {
  const parts = (pathname || "/").split("/").filter(Boolean);
  if (parts[0] === DEFAULT_LANG) return "/" + parts.slice(1).join("/");
  if (OTHER_LANGS.includes(parts[0])) return "/" + unlocalizeParts(parts[0], parts.slice(1)).join("/");
  return "/" + parts.join("/");
}

export default function LanguageSwitcher({ className = "" }) {
  const lang = useLang();
  const t = useT();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const frPath = frPathOf(pathname);
  // Le blog n'existe qu'en français : depuis un article, les autres langues mènent à l'accueil.
  const isBlog = frPath.startsWith("/blog");

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);

  return (
    <div className={`lang-switch ${className}`} ref={ref}>
      <button
        type="button"
        className="lang-switch-btn"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={t("Choisir la langue")}
        onClick={() => setOpen((o) => !o)}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
        </svg>
        <span>{LANG_INFO[lang].short}</span>
      </button>
      {open && (
        <ul className="lang-switch-menu" role="menu">
          {LANGS.map((l) => {
            const href = isBlog && l !== DEFAULT_LANG ? localizePath(l, "/") : localizePath(l, frPath);
            return (
              <li key={l} role="none">
                {/* Lien <a> classique (rechargement complet) : la mise en page change de langue. */}
                <a role="menuitem" href={href} hrefLang={LANG_INFO[l].hreflang} lang={LANG_INFO[l].hreflang} aria-current={l === lang ? "true" : undefined}>
                  <span className="lang-switch-code">{LANG_INFO[l].short}</span> {LANG_INFO[l].name}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
