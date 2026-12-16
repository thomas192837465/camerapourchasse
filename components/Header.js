"use client";

import { useState } from "react";
import Link from "@/components/LocaleLink";
import Image from "next/image";
import { CartIcon, UserIcon, ChevronDownIcon, MenuIcon, CloseIcon, SearchIcon } from "./Icons";
import { useCart } from "@/lib/cart-context";
import BrandLogo from "./BrandLogo";
import LanguageSwitcher from "./LanguageSwitcher";
import { useT, useLang, useLocalePath } from "@/lib/i18n/client";

export default function Header({ content, categories = [], navItems: allNavItems = [], productsLabel: productsLabelProp, productsAllLabel: productsAllLabelProp, productsDropdown = false }) {
  const { count, openDrawer } = useCart();
  const t = useT();
  const lang = useLang();
  const lp = useLocalePath();
  const productsLabel = productsLabelProp || t("Nos caméras");
  const productsAllLabel = productsAllLabelProp || t("Toutes les caméras");
  // Le blog n'existe qu'en français : ses liens sont masqués dans les autres langues.
  const notBlog = () => true; // le blog est traduit dans toutes les langues depuis le 16/12/2026
  const navItems = allNavItems
    .filter((item) => notBlog(item.href))
    .map((item) => (item.children?.length ? { ...item, children: item.children.filter((c) => notBlog(c.href)) } : item));
  const [mobileOpen, setMobileOpen] = useState(false);

  function closeMobile() {
    setMobileOpen(false);
  }

  // Des rayons avec sous-catégories → méga-menu en colonnes ; sinon la liste simple d'avant.
  const hasRayons = categories.some((c) => c.children?.length);
  // Barre des rayons « magasin » sous la recherche : dès qu'il y a au moins 2 rayons.
  const showBar = hasRayons || categories.length >= 2;

  // Menu regroupé en grandes familles (réglage content.menuGroups) : méga-menu avec photos au survol.
  const bySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));
  const megaGroups = (content.menuGroups || [])
    .map((g) => ({ label: g.label, cats: (g.categories || []).map((s) => bySlug[s]).filter(Boolean) }))
    .filter((g) => g.cats.length);

  const announcements = (content.announcementText || "")
    .split("·")
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <>
    {announcements.length || navItems.length ? (
      <div className="announcement-bar announcement-bar--v2">
        <div className="container announcement-inner">
          <div className="announcement-msgs" style={{ "--n": announcements.length }}>
            {announcements.map((msg, i) => (
              <span key={i} className="announcement-msg" style={{ "--i": i }}>
                <AnnouncementIcon index={i} />
                {msg}
              </span>
            ))}
          </div>
          {navItems.length ? (
            <nav className="announcement-links" aria-label={t("Liens utiles")}>
              {navItems.map((item) => (
                <Link key={item.id} href={item.href || "#"}>
                  {item.label}
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
      </div>
    ) : null}
    <header className="site-header">
      <div className="container">
        <Link href="/" className="logo" onClick={closeMobile} aria-label={t("WildTrail, accueil")}>
          <BrandLogo light />
        </Link>

        {/* Recherche : envoie vers /produits?q=… (recherche sur le nom des produits). */}
        <form className="header-search" action={lp("/produits")} method="get" role="search">
          <label htmlFor="header-q" className="sr-only">
            {t("Rechercher un produit")}
          </label>
          <input id="header-q" type="search" name="q" placeholder={t("Rechercher une veste, des rangers, un kit de survie…")} />
          <button type="submit" aria-label={t("Rechercher")}>
            <SearchIcon />
          </button>
        </form>

        <nav className={`main-nav${showBar ? " main-nav--rayons" : ""}`}>
          {(productsDropdown || hasRayons) && categories.length ? (
            <div className="nav-dropdown">
              <Link href="/produits">
                {productsLabel} <ChevronDownIcon />
              </Link>
              {hasRayons ? (
                <div className="nav-dropdown-panel nav-mega-panel">
                  <div className="nav-mega-grid">
                    {categories.map((rayon) => (
                      <div key={rayon.id} className="nav-mega-col">
                        <Link href={`/produits/${rayon.slug}`} className="nav-mega-title">
                          {rayon.name}
                        </Link>
                        {(rayon.children || []).map((sub) => (
                          <Link key={sub.id} href={`/produits/${sub.slug}`}>
                            {sub.name}
                          </Link>
                        ))}
                      </div>
                    ))}
                  </div>
                  <Link href="/produits" className="nav-mega-all">
                    {productsAllLabel}
                  </Link>
                </div>
              ) : (
                <div className="nav-dropdown-panel">
                  {categories.map((cat) => (
                    <Link key={cat.id} href={`/produits/${cat.slug}`}>
                      {cat.name}
                    </Link>
                  ))}
                  <Link href="/produits">{productsAllLabel}</Link>
                </div>
              )}
            </div>
          ) : (
            <Link href="/produits">{productsLabel}</Link>
          )}
          {navItems.map((item) =>
            item.children?.length ? (
              <div className="nav-dropdown" key={item.id}>
                <Link href={item.href || "#"}>
                  {item.label} <ChevronDownIcon />
                </Link>
                <div className="nav-dropdown-panel">
                  {item.children.map((child) => (
                    <Link key={child.id} href={child.href || "#"}>
                      {child.label}
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <Link key={item.id} href={item.href || "#"}>
                {item.label}
              </Link>
            )
          )}
        </nav>

        <div className="header-actions">
          <LanguageSwitcher className="header-lang" />
          <button type="button" className="icon-btn" aria-label={t("Panier")} onClick={openDrawer}>
            <CartIcon />
            <span className="cart-badge" style={{ display: count > 0 ? "flex" : "none" }}>
              {count}
            </span>
          </button>
          <Link href="/compte" className="icon-btn" aria-label={t("Compte")} onClick={closeMobile}>
            <UserIcon />
          </Link>
          <button
            type="button"
            className="icon-btn mobile-menu-toggle"
            aria-label={mobileOpen ? t("Fermer le menu") : t("Ouvrir le menu")}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>

      {showBar ? (
        <nav className="rayons-bar" aria-label={t("Catégories")}>
          <div className="rayons-bar-inner">
            {megaGroups.length
              ? megaGroups.map((g) => (
                  <div key={g.label} className="rayons-bar-item rayons-bar-item--mega">
                    <Link href={`/produits/${g.cats[0].slug}`}>
                      {g.label}
                      <ChevronDownIcon />
                    </Link>
                    <MegaPanel group={g} />
                  </div>
                ))
              : null}
            {(megaGroups.length ? [] : categories).map((rayon) => (
              <div key={rayon.id} className="rayons-bar-item">
                <Link href={`/produits/${rayon.slug}`}>
                  {rayon.name}
                  {rayon.children?.length ? <ChevronDownIcon /> : null}
                </Link>
                {rayon.children?.length ? (
                  <div className="rayons-bar-panel">
                    {rayon.children.map((sub) => (
                      <Link key={sub.id} href={`/produits/${sub.slug}`}>
                        {sub.name}
                      </Link>
                    ))}
                    <Link href={`/produits/${rayon.slug}`} className="rayons-bar-all">
                      {t("Toute la catégorie {name}", { name: rayon.name })}
                    </Link>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </nav>
      ) : null}

      {mobileOpen ? (
        <nav className="mobile-nav" aria-label={t("Menu mobile")}>
          <form className="header-search header-search--mobile" action={lp("/produits")} method="get" role="search">
            <label htmlFor="mobile-q" className="sr-only">
              {t("Rechercher un produit")}
            </label>
            <input id="mobile-q" type="search" name="q" placeholder={t("Rechercher un produit")} />
            <button type="submit" aria-label={t("Rechercher")}>
              <SearchIcon />
            </button>
          </form>
          {megaGroups.length ? (
            megaGroups.map((g) => (
              <details className="mobile-nav-group" key={g.label}>
                <summary>
                  {g.label} <ChevronDownIcon />
                </summary>
                <div className="mobile-nav-sublinks">
                  {g.cats.map((cat) =>
                    cat.children?.length ? (
                      <details key={cat.id} className="mobile-nav-rayon">
                        <summary>
                          {cat.name} <ChevronDownIcon />
                        </summary>
                        <Link href={`/produits/${cat.slug}`} onClick={closeMobile}>
                          {t("Tout voir : {name}", { name: cat.name })}
                        </Link>
                        {cat.children.map((sub) => (
                          <Link key={sub.id} href={`/produits/${sub.slug}`} onClick={closeMobile}>
                            {sub.name}
                          </Link>
                        ))}
                      </details>
                    ) : (
                      <Link key={cat.id} href={`/produits/${cat.slug}`} onClick={closeMobile}>
                        {cat.name}
                      </Link>
                    )
                  )}
                </div>
              </details>
            ))
          ) : (productsDropdown || hasRayons) && categories.length ? (
            <details className="mobile-nav-group">
              <summary>
                {productsLabel} <ChevronDownIcon />
              </summary>
              <div className="mobile-nav-sublinks">
                {categories.map((cat) =>
                  cat.children?.length ? (
                    <details key={cat.id} className="mobile-nav-rayon">
                      <summary>
                        {cat.name} <ChevronDownIcon />
                      </summary>
                      <Link href={`/produits/${cat.slug}`} onClick={closeMobile}>
                        {t("Tout voir : {name}", { name: cat.name })}
                      </Link>
                      {cat.children.map((sub) => (
                        <Link key={sub.id} href={`/produits/${sub.slug}`} onClick={closeMobile}>
                          {sub.name}
                        </Link>
                      ))}
                    </details>
                  ) : (
                    <Link key={cat.id} href={`/produits/${cat.slug}`} onClick={closeMobile}>
                      {cat.name}
                    </Link>
                  )
                )}
                <Link href="/produits" onClick={closeMobile}>
                  {productsAllLabel}
                </Link>
              </div>
            </details>
          ) : (
            <Link className="mobile-nav-link" href="/produits" onClick={closeMobile}>
              {productsLabel}
            </Link>
          )}
          {navItems.map((item) =>
            item.children?.length ? (
              <details className="mobile-nav-group" key={item.id}>
                <summary>
                  {item.label} <ChevronDownIcon />
                </summary>
                <div className="mobile-nav-sublinks">
                  {item.children.map((child) => (
                    <Link key={child.id} href={child.href || "#"} onClick={closeMobile}>
                      {child.label}
                    </Link>
                  ))}
                </div>
              </details>
            ) : (
              <Link key={item.id} className="mobile-nav-link" href={item.href || "#"} onClick={closeMobile}>
                {item.label}
              </Link>
            )
          )}
          <div className="mobile-nav-link mobile-nav-lang" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>{t("Langue")}</span>
            <LanguageSwitcher />
          </div>
        </nav>
      ) : null}
    </header>
    </>
  );
}

/** Petites icônes du bandeau : livraison, retours, France (dans l'ordre des messages). */
function AnnouncementIcon({ index }) {
  const paths = [
    "M3 7h11v8H3zM14 10h4l3 3v2h-7zM7 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
    "M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4",
    "M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  ];
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[index % paths.length]} />
    </svg>
  );
}

/** Méga-menu d'une famille (v2, 15/12) : toutes les catégories visibles d'un coup, en colonnes de
 *  liens (pas de contenu caché au survol), et les photos des catégories à droite. */
function MegaPanel({ group }) {
  const t = useT();
  const features = group.cats.filter((c) => c.image?.url).slice(0, 2);
  return (
    <div className="mega2">
      <div className="mega2-inner">
        <div className="mega2-cols" style={{ "--cols": Math.min(group.cats.length, 3) }}>
          {group.cats.map((c) => (
            <div key={c.id} className="mega2-col">
              <Link href={`/produits/${c.slug}`} className="mega2-title">
                {c.name}
              </Link>
              {c.children?.length ? (
                <ul>
                  {c.children.map((sub) => (
                    <li key={sub.id}>
                      <Link href={`/produits/${sub.slug}`}>{sub.name}</Link>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Link href={`/produits/${c.slug}`} className="mega2-all">
                {t("Tout voir")}
              </Link>
            </div>
          ))}
        </div>
        <div className="mega2-features">
          {features.map((c) => (
            <Link key={c.id} href={`/produits/${c.slug}`} className="mega2-card">
              <Image src={c.image.url} alt="" fill sizes="260px" />
              <span>{c.name}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
